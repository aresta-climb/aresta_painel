# Proposta — Painel Web Unificado de Observabilidade, Métricas e Explorador de Dados (`aresta_painel` / PEA-0044)

## Why

A **PEA-0044** (aprovada em `aresta_api/peas/PEA-0044-painel-observabilidade-e-dados.md` e `aresta_api/peas/anexos/PEA-0044-anexo-tecnico.md`, com contratos publicados em `aresta-climb/aresta_api#52` e BFF completo em `aresta-climb/aresta_backend#87` e `#91`) define a criação do repositório público MPL-2.0 `aresta-climb/aresta_painel` para hospedar a interface web privada `https://painel.arestaclimb.com` via Cloudflare Workers Static Assets + Service Binding `PAINEL_API`.

## What Changes

1. **Casca Edge (`worker/entrada.ts`, `wrangler.jsonc` e `public/_headers`):**
   - `run_worker_first: ["/api/*", "/robots.txt", "/health"]` garantindo que `/api/v1/painel/*` e `/health` (`ROTA_OBTER_SAUDE_PAINEL_API`) sejam encaminhados a `env.PAINEL_API.fetch(req)` e `/robots.txt` responda `Disallow: /`, sem interceptação pelo fallback SPA;
   - `public/_headers` aplicando `X-Robots-Tag`, `CSP`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` em `/*` e `Cache-Control: no-store` em `/` e `/index.html`, mantendo os estáticos fora da cota do Worker, somado à injeção defensiva em `worker/entrada.ts`.
2. **Núcleo SPA, Auth Fail-Closed, ErrorBoundary, Sentry e Cliente API:**
   - Autenticação Supabase (OTP e Google OAuth), consulta `GET /api/v1/painel/sessao`, estados fail-closed `acesso_restrito` e `erro_sessao`, `LimiteErroPainel` (`ErrorBoundary` + hooks `createRoot` React 19) e `@sentry/react` + `@sentry/vite-plugin` (sanitizando tokens e fragmentos OAuth `#access_token`/`?code=` em `beforeSend`/`beforeBreadcrumb`);
   - Cliente tipado (`src/servicos/cliente_painel_api.ts`) usando 100% das constantes `ROTA_*` de `aresta_api/openapi/generated/ts/painel.ts`, discriminando retorno JSON (`camada=atual`) vs `Uint8Array` gzip (`camada=hot|cold`).
3. **Todos os 6 Módulos Operacionais + Gestão de Contas:**
   - **Panorama Geral**, **Detalhes por Croqui** (catálogo via `serving` `v4/indice.binarypb` para `admin`/`dev`, estritamente `sessao.croquis_permitidos` para `autor_croqui`), **Saúde Backends + VM GCP + Supabase**, **Taxa de Erros (Sentry)**, **Saúde das 13 Fontes & Explorador de Epochs 3 Camadas** (enviando `celula_id` + `escopo_primario`, descompressão `DecompressionStream('gzip')`, sobreposição multi-modelo + WeatherNext 3 P10/P50/P90 vs observados) e **Explorador de Dados Abertos (`serving` & `dinamico`)** (decodificando chaves reais `v4/{croqui_id}/compilado.binarypb`, `traducoes/*.binarypb`, `indice.binarypb`, `arquivos_serving.binarypb`, `previsao.binarypb` e `comunidade.binarypb`, com first-wins em enums, `codigo_wmo[] < 0 → null`, visualização para texto/binário não-`.binarypb` e reconstrução YAML determinística), além de **Gestão de Contas RBAC** (`admin`).
4. **Testes de Arquitetura Obrigatórios e 100% de Cobertura Enforced:**
   - `test/arquitetura/cabecalhos_spdx_mpl2.test.ts` (`.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.css`, `.html`, `.yml`, `.yaml`, `.jsonc`, `.env.example`, `public/_headers`), `test/arquitetura/fronteiras_aresta_api.test.ts` (rotas/decoders `aresta_api`, espelhamento 1:1, proibição de `vi.mock` e de imports de `test/` em `src/`/`worker/`), todos os Fakes em `test/fakes/`, e `coverage.thresholds: { lines: 100, functions: 100 }` em `vitest.config.ts`.

## Impact

- **Repositório:** `aresta-climb/aresta_painel` (novo repositório público MPL-2.0).
- **Dependências:** `aresta-climb/aresta_api#52`, `aresta-climb/aresta_backend#87` e `aresta-climb/aresta_backend#91`.
- **Etapas diferidas pós-validação em produção:** remoção dos `.yaml` em `aresta_backend`/`aresta_db` (Fase 4b da PEA-0044) após validação em produção.
