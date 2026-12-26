# Design — Painel Web Unificado de Observabilidade e Explorador de Dados (`aresta_painel` / PEA-0044)

## Context

Ver `proposal.md`. Este repositório implementa a Camada 3 da `PEA-0044`: a aplicação web SPA privada (`painel.arestaclimb.com`) servida por Cloudflare Workers Static Assets (`wrangler.jsonc` + `worker/entrada.ts` + `public/_headers`) conectada via Service Binding `PAINEL_API` ao Worker `aresta-painel-api` (`aresta_backend#87` + `#91`), importando 100% dos contratos REST e decodificadores Protobuf do submódulo `aresta_api/` (`aresta_api#52`).

## Goals / Non-Goals

**Goals:**
- Entregar 100% dos módulos operacionais da PEA-0044 em arquitetura limpa, modular, responsiva e estritamente tipada (`React 19 + TypeScript strict + Vite + @sentry/vite-plugin + Tailwind CSS + Apache ECharts SVGRenderer + @sentry/react + @supabase/supabase-js`).
- Decodificação client-side real de `.json.gz` (`DecompressionStream('gzip')`) e `.binarypb` (`aresta_api/proto/generated/ts/{indice,croqui,traducao_croqui,serving,dinamico}.ts`) com reconstrução YAML determinística.
- 100% de cobertura comportamental (`thresholds: { lines: 100, functions: 100 }` em `vitest.config.ts`), espelhamento 1:1, Fakes isolados em `test/fakes/`, e testes de arquitetura garantindo SPDX `MPL-2.0`, fronteiras `aresta_api` e ausência de `vi.mock`.

**Non-Goals:**
- Qualquer lógica de backend/banco/R2 direto (reside integralmente em `aresta_backend`).
- Remoção de `.yaml` nos buckets públicos (Fase 4b diferida pós-validação em produção).

## Decisions

### 1. Edge Worker (`worker/entrada.ts`), `wrangler.jsonc`, `public/_headers` e CSP
- **`wrangler.jsonc`** (com cabeçalho SPDX `//`):
  - `name: "aresta-painel"`, `main: "worker/entrada.ts"`, `workers_dev: false`, `previews_enabled: false`, `upload_source_maps: true`;
  - `assets: { directory: "./dist", binding: "ASSETS", not_found_handling: "single-page-application", run_worker_first: ["/api/*", "/robots.txt", "/health"] }`;
  - `services: [{ binding: "PAINEL_API", service: "aresta-painel-api" }]`;
  - `routes: [{ pattern: "painel.arestaclimb.com", custom_domain: true }]`;
  - `observability: { enabled: true, traces: { enabled: true } }`.
- **CSP canônica** (compartilhada entre `public/_headers` e `worker/entrada.ts`):
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.supabase.co https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
- **`public/_headers`** (com cabeçalho SPDX `#`): aplica `X-Robots-Tag: noindex, nofollow, noarchive`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff` e `Referrer-Policy: same-origin` em `/*`, e `Cache-Control: no-store` em `/` e `/index.html`, garantindo que estáticos sejam entregues diretamente pela borda sem consumir cota do Worker.
- **`worker/entrada.ts`:** importa `ROTA_OBTER_ROBOTS_TXT_PAINEL`, `ROTA_OBTER_SAUDE_PAINEL_API` e o prefixo `/api/v1/painel/` derivado de `ROTA_OBTER_SESSAO_PAINEL` de `aresta_api/openapi/generated/ts/painel.ts`:
  - `/robots.txt` (`GET`/`HEAD`) → `User-agent: *\nDisallow: /\n` + cabeçalhos anti-indexação (`405` em outros métodos);
  - `/health` ou `/api/v1/painel/*` → encaminha integralmente (método, headers, body, streaming) via `env.PAINEL_API.fetch(req)` (Fail-Fast `500` se `env.PAINEL_API` ausente);
  - Demais rotas (quando acionadas diretamente) → `env.ASSETS.fetch(req)` aplicando os cabeçalhos defensivos e `Cache-Control: no-store` quando `Content-Type` contém `text/html`.
- **Build & Source Maps Sentry (`vite.config.ts` + `.github/workflows/deploy-cloudflare.yml`):**
  - `vite.config.ts` habilita `@sentry/vite-plugin` condicionalmente quando `process.env.SENTRY_AUTH_TOKEN` estiver presente (`sourcemap: "hidden"` e `sourcemaps.filesToDeleteAfterUpload: ["./dist/**/*.map"]`), evitando vazar `.map` nos assets públicos;
  - `deploy-cloudflare.yml` declara `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no `env:` do job e falha explicitamente (Fail-Fast) caso ausentes no deploy da `main`.

### 2. Fronteiras Externas, Fakes em `test/fakes/` e ECharts `SVGRenderer` (Princípio V)
Todos os Fakes `test-only` e seus testes espelhados residem exclusivamente em **`test/fakes/`** (nunca em `src/`):
1. `src/servicos/autenticacao_supabase.ts` ↔ `test/fakes/autenticacao_supabase_fake.ts` (+ `_fake.test.ts`): OTP por e-mail (`signInWithOtp`, `verifyOtp`), Google OAuth (`signInWithOAuth`), leitura/escuta de sessão e `signOut`.
2. `src/servicos/cliente_painel_api.ts` ↔ `test/fakes/cliente_painel_api_fake.ts` (+ `_fake.test.ts`): usa 100% das constantes `ROTA_*` de `aresta_api/openapi/generated/ts/painel.ts`, injeta `Authorization: Bearer <token>`, traduz `ErroApiPainel` em `ErroHttpPainel` (`status`, `codigo`, `mensagem`), reporta falhas `>= 500`/rede ao Sentry, e **discrimina tipos de retorno em `/clima/epochs/conteudo`**:
   - `obterEpochAtualClima(params)` (`camada: "atual"`) → `Promise<RespostaEpochAtualClima>` (JSON direto);
   - `obterEpochCompactadoClima(params)` (`camada: "hot" | "cold"`) → `Promise<Uint8Array>` (`application/gzip` para `DecompressionStream('gzip')`).
3. `src/servicos/telemetria_sentry.ts` ↔ `test/fakes/relator_sentry_fake.ts` (+ `_fake.test.ts`): inicializa `@sentry/react` (`aresta-painel`), sanitiza cabeçalhos (`authorization`, `cookie`, `x-api-key`) e query/fragmento OAuth (`access_token`, `refresh_token`, `code`, `token`) em `beforeSend` **e** `beforeBreadcrumb`.
4. `src/componentes/GraficoEcharts.tsx`: usa `echarts/core` com **`SVGRenderer`** (`echarts.init(el, undefined, { renderer: "svg", width, height })`), renderizando SVG real tanto no navegador quanto no `jsdom` sem nenhum ramo morto `if (jsdom)` e mantendo 100% de cobertura comportamental real!

### 3. Decodificadores Client-Side (`.json.gz`, `.binarypb` e YAML Determinístico)
- `src/decodificadores/descompressor_gzip.ts`: descomprime `Uint8Array` via `DecompressionStream('gzip')` e valida parse JSON Fail-Fast.
- `src/decodificadores/serializador_yaml.ts`: serializador YAML determinístico puro em TypeScript:
  - Converte `NaN`, `Infinity`, `-Infinity` para `null`;
  - Em qualquer propriedade `codigo_wmo` (seja número `< 0` ou array `number[]` contendo elementos `< 0`, como em `SeriePrevisaoFonte.codigo_wmo`), mapeia valores `< 0` para `null`;
  - Serializa arrays escalares compactos inline (`[1, null, 61]`) e objetos com chaves ordenadas e escape seguro.
- `src/decodificadores/resolvedor_proto.ts`:
  - Mapeia deterministicamente os caminhos **reais** de `aresta-serving` (`aresta_db/serving/update_serving.py`) e `aresta-dinamico`:
    - `serving`: `(?:^|/)indice\.binarypb$` → `decodificarIndice`; `(?:^|/)compilado\.binarypb$` → `decodificarCroqui`; `(?:^|/)traducoes/[^/]+\.binarypb$` → `decodificarPacoteTraducaoCroqui`; `(?:^|/)(?:arquivos_serving|arquivos)\.binarypb$` → `decodificarArquivosServing`.
    - `dinamico`: `(?:^|/)indice\.binarypb$` → `decodificarIndiceDinamico`; `(?:^|/)picos/[^/]+/previsao\.binarypb$` → `decodificarPrevisaoPicoDetalhada`; `(?:^|/)picos/[^/]+/comunidade\.binarypb$` → `decodificarComunidadePico`.
  - **Resolução simbólica de enums com *first-wins*:** ao inverter tabelas `*_Enum` (`GrauVia_GrauVia`, `StatusSaudeFonteDinamica_Enum`, `NivelAlertaInmet_Enum`, `StatusMedicaoChuvaDinamico_Enum`, `TipoAscensaoComunidade_Enum`, `CategoriaAlertaComunidade_Enum`, etc.), preserva sempre a **primeira chave** para cada valor numérico (mantendo `BR_7A` em vez de sobrescrever por `US_5_11A`).
  - Para objetos não-`.binarypb` (`LICENCA.txt`, `.yaml`, `.json`, `.txt`, `.webp`, `.db`), fornece classificadores claros em `PaginaDadosAbertos.tsx` (exibição de texto UTF-8 com Copiar/Baixar para texto/JSON/YAML e resumo de metadados + botão Baixar para binários opacos como `.webp`/`.db`).

### 4. Módulos de UI, Resiliência Fail-Closed e Janelas Temporais
- `src/componentes/LimiteErroPainel.tsx`: `ErrorBoundary` React 19 que captura erros de renderização, reporta ao `telemetria_sentry.ts` e exibe fallback explícito com botão de recarregar (nunca tela branca). `src/main.tsx` também conecta `onUncaughtError` / `onCaughtError` do `createRoot`.
- `src/App.tsx`: máquina de estados fail-closed completa: `carregando` → `nao_autenticado` | `erro_sessao` (com mensagem clara + botão Tentar novamente + Sair) | `acesso_restrito` (`autorizado === false`) | `autorizado` (`admin`: 7 abas; `dev`: 6 abas; `autor_croqui`: apenas Detalhes por Croqui).
- `src/componentes/formatadores.ts`: utilitários puros em `snake_case` (números PT-BR, bytes, duração, datas UTC, percentuais e cálculo de intervalos).
- **Seletor de croquis em `PaginaDetalhesCroqui.tsx` e `PaginaGestaoContas.tsx`:** para `admin`/`dev`, carrega a lista completa (`id` + `nome`) decodificando `v4/indice.binarypb` via `listarDadosAbertos({ bucket: "serving" })` + `obterObjetoDadosAbertos` + `decodificarIndice` (com campo de busca/input livre); para `autor_croqui`, utiliza estritamente `sessao.croquis_permitidos` sem chamar `/dados-abertos/*`.
- **Limites de janela alinhados ao BFF:** `/saude/backends` e `/clima/saude` limitados a até `90` dias (padrão `7` dias); `/clima/epochs` até `365` dias (padrão `30` dias); `/analytics/*` até `730` dias (padrão `28` dias).
- **Sobreposição climática em `PaginaClimaObservabilidade.tsx`:** ao selecionar um ponto (público ou calibração) e um dia em `hot`/`cold`, envia `celula_id = ponto.celulas_por_fonte[fonte_id]` e `escopo_primario = ponto.escopo_por_fonte?.[fonte_id]`, descomprime os micro-arquivos no navegador via `DecompressionStream('gzip')`, extrai `previsoes_por_celula[celula_id]` de múltiplos modelos (incluindo faixas P10/P50/P90 do `weathernext_3`) e sobrepõe observações disponíveis do dia (`pardig`, `tempo_real` CEMADEN/Radar, `radar_calibracao`), mantendo botão para inspecionar e baixar o JSON bruto.

### 5. Testes de Arquitetura e Limites de Cobertura (`vitest.config.ts`)
- `vitest.config.ts`: `environment: "jsdom"`, `coverage: { provider: "v8", include: ["src/**/*.{ts,tsx}", "worker/**/*.ts"], exclude: ["**/*.test.{ts,tsx}"], thresholds: { lines: 100, functions: 100 } }`.
- `test/arquitetura/cabecalhos_spdx_mpl2.test.ts`: valida `SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors` e `SPDX-License-Identifier: MPL-2.0` em 100% dos arquivos `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.css`, `.html` (aceitando `<!doctype html>` antes de `<!-- ... -->`), `.yml`, `.yaml` (incluindo `.openspec.yaml`), `.jsonc` (`wrangler.jsonc`), `.env.example` e `public/_headers`, além de conferir `"license": "MPL-2.0"` em `package.json`.
- `test/arquitetura/fronteiras_aresta_api.test.ts`: verifica em `src/` e `worker/` (1) zero rotas `/api/v1/painel/` hardcoded fora de `aresta_api/openapi/generated/ts/painel.ts`; (2) zero decodificadores Protobuf manuais fora de `aresta_api/proto/generated/ts/`; (3) espelhamento 1:1 de arquivos `.test.ts(x)` para cada módulo em `src/` e `worker/`; (4) zero imports de `test/` dentro de `src/` ou `worker/`; e (5) zero uso de `vi.mock` nos arquivos de teste.

## Matriz de Integração Transversal

| Ponto de Integração no Ecossistema | Estado Atual / Contrato | Ação Obrigatória em `aresta_painel` |
| :--- | :--- | :--- |
| `aresta_api/openapi/generated/ts/painel.ts` | 18 rotas + DTOs canônicos (`#52`) | Fonte única de todas as rotas (`ROTA_*`) em `worker/entrada.ts`, `cliente_painel_api.ts`, páginas e Fakes |
| `aresta_api/openapi/generated/ts/clima_dinamico.ts` | Contratos `v2` de epochs climáticos | Tipagem dos `.json.gz` descomprimidos em `PaginaClimaObservabilidade.tsx` |
| `aresta_api/proto/generated/ts/{indice,croqui,traducao_croqui,serving,dinamico}.ts` | Decoders Protobuf oficiais | Importados diretamente em `resolvedor_proto.ts` para todas as chaves reais de `serving` e `dinamico` |
| `aresta-painel-api` (`aresta_backend#87` + `#91`) | Worker BFF privado (`workers_dev: false`) | Conectado em `wrangler.jsonc` (`PAINEL_API` + `run_worker_first`) e `worker/entrada.ts` (`/api/v1/painel/*` e `/health`) |
| `.github/workflows/{pr-code-validator,deploy-cloudflare}.yml` | CI de PR e deploy na `main` | Valida governança PEA, `npm ci`, `typecheck`, testes de arquitetura + 100% cobertura, build + `@sentry/vite-plugin` e deploy Fail-Fast |

### Estratégia de Verificação (Jornada E2E, Escala Determinística e Smoke Build)
- **Jornada Ponta a Ponta (`test/jornada_painel_e2e.test.tsx`):** renderiza `<App />` real com `test/fakes/cliente_painel_api_fake.ts` e `test/fakes/autenticacao_supabase_fake.ts` cobrindo: (1) erro `502` de sessão (`erro_sessao` fail-closed); (2) login OTP → Acesso Restrito (`autorizado: false`); (3) `autor_croqui` vê somente `croquis_permitidos` e feedbacks sem chamar `/dados-abertos/*`; (4) `dev` percorre Panorama (toggle normalização), Backends, Sentry, Clima (`atual` JSON + `hot`/`cold` gzip descomprimido com `celula_id` e `escopo_primario`) e Dados Abertos (decodificando `v4/br_mg_cipo/compilado.binarypb` e `v1/picos/br_mg_cipo/previsao.binarypb` para YAML reconstruído + texto `LICENCA.txt`); (5) `admin` cria/revoga conta em Gestão de Contas e vê erro `409` anti-lockout.
- **Escala Determinística (Anti-Flaky):** `test/decodificadores/escala_dados_e_clima.test.ts` com fixture fixa de `500` croquis (`codificarIndice`), `240` passos horários (`codificarPrevisaoPicoDetalhada` com `NaN` e `codigo_wmo: -1`) e micro-arquivo gzip de `200` células.
- **Smoke Pós-Build:** `npm run typecheck`, `npm run test:coverage` (**100% linhas e funções enforced**) e `npm run build` (`dist/index.html` + bundles sem `.map` público).

## Risks / Trade-offs

- **Risco:** `SVGRenderer` do ECharts em gráficos muito densos → **Mitigação:** janelas de observabilidade têm dezenas a centenas de pontos (ideal para SVG nítido em HiDPI e 100% testável em `jsdom` sem ramos mortos).
- **Risco:** esquecer cabeçalho SPDX em arquivos de configuração → **Mitigação:** `cabecalhos_spdx_mpl2.test.ts` audita `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.css`, `.html`, `.yml`, `.yaml`, `.jsonc`, `.env.example` e `public/_headers` em todo PR.
