# painel-web-observabilidade-e-dados Specification

## Purpose

Especifica a aplicação web privada `painel.arestaclimb.com` (SPA React 19 + Edge Worker Cloudflare Workers Static Assets + decodificadores client-side `.json.gz`/`.binarypb` → YAML + governança SPDX MPL-2.0) definida na PEA-0044.

## Requirements

### Requirement: Casca Edge Cloudflare Workers Static Assets, Run-Worker-First e Anti-Indexação
O `wrangler.jsonc` MUST configurar `run_worker_first` para `/api/*`, `/robots.txt` e `/health`, enquanto `worker/entrada.ts` encaminha `/api/v1/painel/*` e `/health` via Service Binding `PAINEL_API` e serve `/robots.txt` (`Disallow: /`); `public/_headers` e `worker/entrada.ts` MUST aplicar `X-Robots-Tag: noindex, nofollow, noarchive`, `Content-Security-Policy`, `nosniff`, `same-origin` e `no-store` em HTML.

#### Scenario: Encaminhamento via Service Binding e proteção sem interceptação SPA
- **WHEN** o cliente requisita `/api/v1/painel/sessao`, `/health`, `/robots.txt` ou a rota SPA `/clima`
- **THEN** `/api/v1/painel/sessao` e `/health` vão para `env.PAINEL_API.fetch`, `/robots.txt` retorna `Disallow: /` e assets/HTML recebem os cabeçalhos defensivos anti-indexação.

### Requirement: Autenticação Supabase, RBAC Fail-Closed, ErrorBoundary e Gestão de Contas
A SPA MUST exigir login Supabase (OTP ou Google) e `GET /api/v1/painel/sessao`, tratando fail-closed tanto `autorizado === false` (Acesso Restrito) quanto erro de rede/5xx (`erro_sessao`), envolvendo a aplicação em `LimiteErroPainel` (`ErrorBoundary` + Sentry sanitizando tokens OAuth), exibindo abas escopadas por papel e Gestão de Contas apenas para `admin`.

#### Scenario: Falha de sessão, conta sem papel e escopo restrito do autor de croqui
- **WHEN** `GET /api/v1/painel/sessao` falha com `502`, retorna `autorizado: false` ou retorna `autor_croqui`
- **THEN** falha `502` mostra erro explícito sem liberar telas, `autorizado: false` mostra Acesso Restrito e `autor_croqui` vê somente seus `croquis_permitidos` sem chamar `/dados-abertos/*`.

### Requirement: Módulos de Analytics (Panorama e Croqui), Saúde de Backends e Erros Sentry
A SPA MUST renderizar Panorama Geral (6 scorecards, toggle `2x → 1x`, selo `latencia_pendente_cadastro_ga4`, gráficos ECharts SVG e Umami), Detalhes por Croqui (escopo corrigido, catálogo via `serving` para `admin`/`dev` e feedbacks `[Croqui]`), Saúde Backends + VM GCP + Supabase (limite 90 dias) e Erros Sentry filtráveis por período, projeto, `servico` e `ambiente`.

#### Scenario: Operador alterna normalização histórica e filtra erros Sentry por serviço
- **WHEN** `admin`/`dev` alterna `normalizar_historico` no Panorama ou filtra Erros Sentry por `servico`
- **THEN** a SPA consulta a rota canônica correspondente de `aresta_api` e atualiza scorecards, gráficos ECharts e tabela de issues sem inventar métricas.

### Requirement: Saúde Climática das 13 Fontes e Explorador de Epochs 3 Camadas
A SPA MUST exibir saúde das 13 fontes (limite 90 dias), cota BigQuery e UFs CEMADEN, além do explorador 3 camadas (limite 365 dias) tratando `camada=atual` como JSON direto (`RespostaEpochAtualClima`) e `hot`/`cold` como `.json.gz` descomprimido via `DecompressionStream('gzip')`, enviando `celula_id` e `escopo_primario` e plotando modelos + WeatherNext 3 P10/P50/P90 vs observados.

#### Scenario: Distinção JSON vs gzip entre camada atual e hot/cold com fallback de célula
- **WHEN** `admin`/`dev` abre um epoch `atual` e um epoch `hot`/`cold` de um ponto de calibração
- **THEN** `atual` renderiza diretamente o JSON `RespostaEpochAtualClima`, enquanto `hot`/`cold` envia `celula_id` e `escopo_primario`, descomprime o gzip no cliente e plota `previsoes_por_celula[celula_id]`.

### Requirement: Explorador Client-Side de Dados Abertos (.binarypb) e Reconstrução YAML
O explorador MUST navegar em `serving` e `dinamico`, decodificar no navegador as chaves reais (`*/indice.binarypb`, `*/compilado.binarypb`, `*/traducoes/*.binarypb`, `*/arquivos_serving.binarypb`, `v1/picos/*/previsao.binarypb`, `v1/picos/*/comunidade.binarypb`) via `aresta_api/proto/generated/ts/`, tratar arquivos texto/binários não-`.binarypb`, usar first-wins em enums e converter `NaN` e `codigo_wmo[] < 0` para `null` no YAML reconstruído.

#### Scenario: Decodificação client-side de compilado.binarypb e previsao.binarypb com YAML fiel
- **WHEN** `admin`/`dev` abre `v4/br_mg_cipo/compilado.binarypb` ou `v1/picos/br_mg_cipo/previsao.binarypb`
- **THEN** a SPA decodifica com o decoder oficial de `aresta_api`, preserva graduação brasileira (first-wins), mapeia `codigo_wmo: -1` e `NaN` para `null` no YAML e oferece Copiar/Baixar `.yaml`/`.json`.

### Requirement: Conformidade Arquitetural SPDX MPL-2.0, Fronteiras aresta_api e Cobertura 100%
Os testes de arquitetura MUST falhar se qualquer arquivo suportando comentários (`.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.css`, `.html`, `.yml`, `.yaml`, `.jsonc`, `.env.example`, `public/_headers`) omitir cabeçalho SPDX `MPL-2.0`, se houver rotas `/api/v1/painel/*` hardcoded, `vi.mock`, imports de `test/` em `src/`/`worker/` ou quebra de espelhamento 1:1, com `thresholds` de 100% em `vitest.config.ts`.

#### Scenario: Validação automática de SPDX MPL-2.0, fronteiras e 100% cobertura em CI
- **WHEN** `npm run test:coverage` executa em Pull Request
- **THEN** `cabecalhos_spdx_mpl2.test.ts`, `fronteiras_aresta_api.test.ts` e o threshold de 100% de linhas/funções garantem conformidade total.
