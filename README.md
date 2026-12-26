# Aresta Painel (`painel.arestaclimb.com`)

Painel web **100% privado** de observabilidade operacional, métricas de uso e croquis, saúde meteorológica multi-camadas e explorador client-side de dados abertos (`.binarypb` → visualização estruturada e reconstrução YAML) do ecossistema **Aresta Climb** (especificado na `PEA-0044`).

## Licença e Transparência

- **Código-fonte aberto sob Mozilla Public License 2.0 (`MPL-2.0`):** nenhum segredo, token ou dado operacional vive neste repositório. Todos os arquivos-fonte e configurações exigem cabeçalho SPDX `MPL-2.0` verificado automaticamente pela suíte de testes de arquitetura.
- **Instância de produção (`https://painel.arestaclimb.com`) 100% privada:** protegida em modo *fail-closed* por Supabase Auth + RBAC (`admin`, `dev`, `autor_croqui`), bloqueio de indexação (`robots.txt` com `Disallow: /` + `X-Robots-Tag: noindex, nofollow, noarchive`) e Service Binding privado (`PAINEL_API`) com o Worker `aresta-painel-api` (`aresta_backend`).

## Arquitetura

- **Frontend SPA:** React 19 + TypeScript estrito + Vite + Tailwind CSS + Apache ECharts + `@sentry/react` + `@supabase/supabase-js`.
- **Edge Worker (`worker/entrada.ts`):** Cloudflare Workers Static Assets (`not_found_handling: "single-page-application"`) com encaminhamento sem rede pública `/api/v1/painel/*` via Service Binding `PAINEL_API`.
- **Contratos Canônicos (`aresta_api/`):** submódulo oficial contendo `openapi/generated/ts/painel.ts`, `openapi/generated/ts/clima_dinamico.ts` e os decoders Protobuf `proto/generated/ts/{indice,croqui,traducao_croqui,dinamico}.ts`.

## Comandos

```bash
npm ci
npm run dev
npm run typecheck
npm run test:coverage
npm run build
```
