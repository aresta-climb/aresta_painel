# Aresta Painel (`painel.arestaclimb.com`)

Painel web **100% privado** de observabilidade operacional, métricas de uso e croquis, saúde meteorológica multi-camadas e explorador client-side de dados abertos (`.binarypb` → visualização estruturada e reconstrução YAML) do ecossistema **Aresta Climb** (especificado na `PEA-0044`).

## Licença e Transparência

- **Código-fonte aberto sob Mozilla Public License 2.0 (`MPL-2.0`):** nenhum segredo, token ou dado operacional vive neste repositório. Todos os arquivos-fonte e configurações exigem cabeçalho SPDX `MPL-2.0` verificado automaticamente pela suíte `test/arquitetura/cabecalhos_spdx_mpl2.test.ts`.
- **Instância de produção (`https://painel.arestaclimb.com`) 100% privada:** protegida em modo *fail-closed* por Supabase Auth + RBAC (`admin`, `dev`, `autor_croqui`), bloqueio de indexação (`robots.txt` com `Disallow: /` + `X-Robots-Tag: noindex, nofollow, noarchive`) e Service Binding privado (`PAINEL_API`) com o Worker `aresta-painel-api` (`aresta_backend`).

## Módulos e Papéis RBAC

| Módulo | `admin` | `dev` | `autor_croqui` |
| :--- | :---: | :---: | :---: |
| **Panorama Geral (GA4 + Umami)** | Sim | Sim | Não |
| **Detalhes por Croqui + Feedbacks `[Croqui]`** | Todos | Todos | Apenas `croquis_permitidos` |
| **Saúde de Backends, VM GCP e Supabase (≤ 90d)** | Sim | Sim | Não |
| **Taxa de Erros e Issues Abertas (Sentry)** | Sim | Sim | Não |
| **Observabilidade Climática (13 fontes + Epochs 3 camadas)** | Sim | Sim | Não |
| **Explorador de Dados Abertos (`.binarypb` → YAML)** | Sim | Sim | Não |
| **Gestão de Contas, Papéis e Auditoria** | Sim | Não | Não |

## Arquitetura

- **Frontend SPA (`src/`):** React 19 + TypeScript estrito + Vite + Tailwind CSS v4 + Apache ECharts (`SVGRenderer`) + `@sentry/react` (`LimiteErroPainel` + hooks `onUncaughtError`/`onCaughtError`) + `@supabase/supabase-js`.
- **Decodificadores Client-Side (`src/decodificadores/`):** descompressão `.json.gz` via `DecompressionStream('gzip')`, decodificação `.binarypb` via `aresta_api/proto/generated/ts/` com resolução *first-wins* de enums e serialização YAML determinística (`NaN` e `codigo_wmo < 0` mapeados para `null`).
- **Edge Worker (`worker/entrada.ts` + `wrangler.jsonc` + `public/_headers`):** Cloudflare Workers Static Assets com `run_worker_first: ["/api/*", "/robots.txt", "/health"]`, encaminhando `/api/v1/painel/*` e `/health` ao BFF via Service Binding `PAINEL_API`. Deploy contínuo da `main` gerenciado nativamente pelo **Cloudflare Workers Builds** (sem `CLOUDFLARE_API_TOKEN` no GitHub).
- **Contratos Canônicos (`aresta_api/`):** submódulo oficial contendo `openapi/generated/ts/painel.ts`, `openapi/generated/ts/clima_dinamico.ts` e `proto/generated/ts/{indice,croqui,traducao_croqui,serving,dinamico}.ts`.

## Variáveis Públicas de Build

Consulte [`.env.example`](.env.example). Nenhuma chave privada ou token de servidor é exposto ao navegador:

- `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (obrigatórias em modo *Fail-Fast*);
- `VITE_SENTRY_DSN` e `VITE_SENTRY_ENVIRONMENT` (observabilidade do projeto `aresta-painel`).

## Comandos e Verificação Local

```bash
npm ci
npm run dev
npm run typecheck
npm run test:coverage
npm run build
```

Os testes de arquitetura (`test/arquitetura/`) validam automaticamente cabeçalhos SPDX `MPL-2.0`, uso exclusivo de contratos de `aresta_api`, espelhamento 1:1 de testes, ausência de `vi.mock`, isolamento de Fakes em `test/fakes/` e cobertura mínima de **100% de linhas e funções**.
