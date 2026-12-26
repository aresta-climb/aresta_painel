# Tasks

## 1. Configuração do Projeto, Workflows, Testes de Arquitetura e Edge Worker

- [x] 1.1 Configurar `package.json` (`"license": "MPL-2.0"`), `tsconfig.json`, `vite.config.ts` (com `@sentry/vite-plugin` condicional `sourcemap: "hidden"` e remoção de `.map` após upload), `vitest.config.ts` (com `coverage.thresholds: { lines: 100, functions: 100 }`), `index.html`, `wrangler.jsonc` (`run_worker_first: ["/api/*", "/robots.txt", "/health"]`), `public/_headers`, `.env.example` e `src/estilos.css` (Tailwind v4), e gerar `package-lock.json` determinístico; atualizar `.github/workflows/deploy-cloudflare.yml` (credenciais no `env:` do job com Fail-Fast); todos os arquivos suportando comentários com cabeçalho SPDX `MPL-2.0`.
- [x] 1.2 Implementar em TDD os testes de arquitetura obrigatórios `test/arquitetura/cabecalhos_spdx_mpl2.test.ts` (validando `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.css`, `.html`, `.yml`, `.yaml`, `.jsonc`, `.env.example`, `public/_headers` e `"license": "MPL-2.0"` em `package.json`) e `test/arquitetura/fronteiras_aresta_api.test.ts` (rotas `aresta_api`, decoders Protobuf, espelhamento 1:1, proibição de `vi.mock` e proibição de imports de `test/` em `src/`/`worker/`); verificar via `vitest`.
- [x] 1.3 Implementar em TDD `worker/entrada.ts` + `worker/entrada.test.ts` (encaminhamento `/api/v1/painel/*` e `/health` via Service Binding `PAINEL_API` preservando método/headers/body/streaming, `/robots.txt` `GET`/`HEAD` com `Disallow: /`, e assets SPA via `ASSETS` com cabeçalhos CSP/anti-indexação e `no-store` em HTML).

## 2. Decodificadores Client-Side (`.json.gz`, `.binarypb` e Reconstrução YAML)

- [x] 2.1 Implementar em TDD `src/decodificadores/descompressor_gzip.ts` + `.test.ts` (descompressão client-side via `DecompressionStream('gzip')` + parse JSON Fail-Fast).
- [x] 2.2 Implementar em TDD `src/decodificadores/serializador_yaml.ts` + `.test.ts` (serializador YAML determinístico convertendo `NaN`/`Infinity` e valores `< 0` em escalares ou arrays `codigo_wmo` para `null`, arrays escalares inline e ordenação estável).
- [x] 2.3 Implementar em TDD `src/decodificadores/resolvedor_proto.ts` + `.test.ts` (casando caminhos reais `v4/{id}/compilado.binarypb`, `*/indice.binarypb`, `*/traducoes/*.binarypb`, `*/arquivos_serving.binarypb`, `v1/indice.binarypb`, `v1/picos/*/previsao.binarypb` e `v1/picos/*/comunidade.binarypb` via `aresta_api/proto/generated/ts/`, resolução simbólica de enums *first-wins* e classificação de arquivos não-`.binarypb`) e `test/decodificadores/escala_dados_e_clima.test.ts` (fixture fixa de 500 croquis, 240 passos horários e 200 células gzip).

## 3. Serviços de Fronteira e Fakes Determinísticos em `test/fakes/`

- [x] 3.1 Implementar em TDD `src/servicos/telemetria_sentry.ts` + `.test.ts` e `test/fakes/relator_sentry_fake.ts` + `.test.ts` (`@sentry/react` com sanitização de headers e query/fragmentos OAuth em `beforeSend` e `beforeBreadcrumb`).
- [x] 3.2 Implementar em TDD `test/fakes/autenticacao_supabase_fake.ts` + `.test.ts` e `src/servicos/autenticacao_supabase.ts` + `.test.ts` (OTP por e-mail, Google OAuth, sessão e logout).
- [x] 3.3 Implementar em TDD `test/fakes/cliente_painel_api_fake.ts` + `.test.ts` e `src/servicos/cliente_painel_api.ts` + `.test.ts` (todas as constantes `ROTA_*` de `aresta_api/openapi/generated/ts/painel.ts`, `ErroHttpPainel`, discriminação JSON `camada=atual` vs `Uint8Array` gzip `hot|cold` e reporte Sentry).

## 4. Componentes Base, Resiliência Fail-Closed e Todos os 6 Módulos + Gestão de Contas

- [x] 4.1 Implementar em TDD `src/componentes/GraficoEcharts.tsx` + `.test.tsx` (`echarts/core` + `SVGRenderer`, sem ramos mortos jsdom), `src/componentes/LimiteErroPainel.tsx` + `.test.tsx` (`ErrorBoundary` React 19 + Sentry) e `src/componentes/formatadores.ts` + `.test.ts` (`snake_case`, formatação PT-BR e cálculo de intervalos).
- [x] 4.2 Implementar em TDD `src/paginas/TelaLogin.tsx` + `.test.tsx`, `src/paginas/TelaAcessoRestrito.tsx` + `.test.tsx` e `src/paginas/PaginaGestaoContas.tsx` + `.test.tsx` (catálogo de croquis via `serving` `v4/indice.binarypb` para `admin`).
- [x] 4.3 Implementar em TDD `src/paginas/PaginaPanorama.tsx` + `.test.tsx` e `src/paginas/PaginaDetalhesCroqui.tsx` + `.test.tsx` (catálogo via `serving` para `admin`/`dev` e estritamente `sessao.croquis_permitidos` para `autor_croqui` sem chamar `/dados-abertos/*`).
- [x] 4.4 Implementar em TDD `src/paginas/PaginaSaudeBackends.tsx` + `.test.tsx` (limite 90d) e `src/paginas/PaginaErrosSentry.tsx` + `.test.tsx`.
- [x] 4.5 Implementar em TDD `src/paginas/PaginaClimaObservabilidade.tsx` + `.test.tsx` (saúde 13 fontes 90d + explorador 3 camadas 365d distinguindo `atual` JSON vs `hot`/`cold` gzip com envio de `celula_id` e `escopo_primario`, sobreposição multi-modelo + WeatherNext 3 P10/P50/P90 vs observados) e `src/paginas/PaginaDadosAbertos.tsx` + `.test.tsx` (árvore R2 + decodificador `.binarypb` + visualização texto/binário não-`.binarypb` + abas Estruturada/YAML/JSON + Copiar/Baixar).
- [x] 4.6 Implementar em TDD `src/App.tsx` + `.test.tsx` (incluindo estado fail-closed `erro_sessao`), `src/main.tsx` + `.test.tsx` (hooks React 19 `onUncaughtError`/`onCaughtError`) e a jornada ponta a ponta `test/jornada_painel_e2e.test.tsx`; atualizar `README.md`; validar `npm run typecheck`, `npm run test:coverage` (**100% linhas e funções**) e `npm run build`.

## Workflow follow-up

- Conduzir revisão adversarial no Portão 1 (plano) e Portão 2 (código) via Swarm (`revisor-painel`) até `CODIGO_APROVADO`.
- Arquivar a change OpenSpec (`openspec archive`) sincronizando delta specs para `openspec/specs/`.
- Commit DCO (`-s`), push e abertura de Draft PR em `aresta-climb/aresta_painel` aguardando CI 100% verde.
