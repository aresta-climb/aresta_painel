# Princípios de Engenharia Aresta (`aresta_painel`)

Para garantir que o código do Painel Unificado de Observabilidade do ecossistema Aresta Climb se mantenha coeso, seguro, testável, sustentável e fiel aos contratos do ecossistema, adotamos treze princípios inegociáveis.

## I. Tudo em Português
Todo o repositório deve **OBRIGATORIAMENTE** ser em português brasileiro (PT-BR): documentação, especificações OpenSpec, comentários, docstrings (JSDoc/TSDoc), mensagens de erro/interface, nomes de módulos, componentes, tipos, funções e variáveis.
*Exceções:* nomes de bibliotecas de terceiros, APIs nativas do DOM/Web Standards/Cloudflare Workers, termos técnicos consolidados e títulos exigidos em inglês pelo schema OpenSpec.

## II. Modularidade e Desacoplamento (Library-First / Feature-First)
Toda funcionalidade DEVE ser estruturada em módulos independentes, coesos e testáveis isoladamente:
- Lógica de domínio, decodificadores `.binarypb`, serializador YAML determinístico, formatação e clientes HTTP vivem fora dos componentes visuais React;
- Cada módulo possui interface pública clara e propósito único.

## III. Testes Orientados a Comportamento e Espelhamento 1:1
Os testes devem validar **o que** o módulo ou tela faz (comportamento observável), nunca detalhes privados:
- **Espelhamento 1:1 Obrigatório:** todo arquivo `.ts`/`.tsx` de produção em `src/` e `worker/` DEVE possuir seu arquivo espelhado `.test.ts`/`.test.tsx` correspondente;
- **Proibição de Change-Detector Tests:** proibido testar detalhes privados ou replicar lógica de produção no asserto.

## IV. 100% de Cobertura Comportamental e TDD (Red-Green-Refactor)
- **Red → Green → Refactor:** testes comportamentais falhando antes do código de produção;
- **100% de Cobertura:** toda alteração deve manter 100% de cobertura (linhas e funções) em `npm run test:coverage` obtida pela API pública/interação real na UI;
- **Resolução pelo Design:** ramos inalcançáveis indicam defeito no código de produção (código morto ou acoplamento direto), nunca devendo ser mascarados por mocks internos.

## V. Fidelidade de Produção, Anti-Mocking e Testes de Integração em Primeiro Lugar
- **Proibição de Mocks para Código Interno:** proibido usar `vi.mock` para isolar módulos internos, decodificadores Protobuf ou helpers do próprio projeto;
- **Fakes Determinísticos nas Fronteiras Externas:** apenas fronteiras externas (rede `/api/v1/painel/*`, sessão Supabase Auth, canvas gráfico ECharts em jsdom e SDK Sentry) podem usar bibliotecas `test-only` de Fakes determinísticos (`*_fake.ts`), obrigatoriamente cobertas por testes espelhados (`*_fake.test.ts`).

## VI. Simplicidade, Anti-Abstração e Documentação Contínua
- Prefira código declarativo e legível a abstrações prematuras;
- Documente *o porquê* (intenção) em TSDoc/JSDoc e mantenha o `README.md` atualizado.

## VII. Cabeçalhos SPDX `MPL-2.0` Obrigatórios (Validados por Teste de Arquitetura)
Todo arquivo de código-fonte, estilo, HTML, configuração YAML ou workflow do repositório (incluindo `.openspec.yaml` e `.github/workflows/*.yml`) DEVE conter obrigatoriamente nos comentários iniciais:
- `SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors`
- `SPDX-License-Identifier: MPL-2.0`

Essa regra é garantida em CI pelo teste de arquitetura `test/arquitetura/cabecalhos_spdx_mpl2.test.ts`.

## VIII. Fail-Fast, Privacidade Fail-Closed e Observabilidade Obrigatória no Sentry
- **Fail-Closed por Padrão:** nenhuma tela operacional é renderizada sem sessão autenticada e papel explícito (`admin`, `dev` ou `autor_croqui`) retornado por `GET /api/v1/painel/sessao`; contas sem papel veem apenas a tela de Acesso Restrito;
- **Zero Fallbacks Silenciosos:** proibido engolir erros com `catch {}` vazio; toda falha inesperada de API, decodificação ou renderização é exibida de forma explícita e reportada ao projeto Sentry `aresta-painel` via `@sentry/react` (removendo cabeçalhos sensíveis em `beforeSend`).
- **Honestidade de Relato (Fail-Fast na Comunicação):** seja estritamente honesto em respostas, descrições de PR, diagnósticos e revisões: destaque com proeminência qualquer falha conhecida, lacuna de teste, verificação não executada ou pendente, efeito colateral fora do escopo ou dado ausente/parcial — nunca os omita nem minimize para aparentar sucesso. Trate *"testes passaram"* como fato restrito ao que foi exercitado, jamais como prova absoluta de ausência de defeitos.

## IX. Responsividade Inegociável da UI e Decodificação Client-Side Não Bloqueante
- Descompressão `.json.gz` (`DecompressionStream('gzip')`), decodificação `.binarypb` e reconstrução YAML acontecem 100% no navegador do operador de forma assíncrona, sem travar a thread de interface.

## X. Proibição Absoluta de Dados Mockados ou Inventados em Produção
- Zero métricas sintéticas, listas de exemplo ou *placeholders* disfarçados de dados reais em `src/` ou `worker/`. Quando a fonte retornar indisponibilidade ou `latencia_pendente_cadastro_ga4: true`, a UI exibe explicitamente o estado real.

## XI. Governança de PMAs, OpenSpec e Pull Requests
- Toda funcionalidade nova exige `PMA-NNNN` aprovada na `main` de `aresta_api/pmas/` (sem campo `Status` de exceção como `Rascunho` ou `Rejeitada`) + OpenSpec local em `openspec/` antes de código de produção (caso não exista PMA aprovada, interrompa e conduza `/explorar-pma` → `/grill-me` → `/propor-pma`);
- Todos os commits devem ser assinados com DCO (`git commit -s`), mantendo o submódulo `aresta_api` sempre íntegro.

## XII. Fronteiras de Repositório e Contratos Canônicos em `aresta_api`
- Toda infraestrutura de backend (Supabase migrations, Edge Functions, Cloudflare Workers de API) reside em `aresta_backend`; este repositório contém exclusivamente a SPA web e o fina casca de Cloudflare Workers Static Assets (`worker/entrada.ts`) conectada via Service Binding `PAINEL_API`;
- Rotas `/api/v1/painel/*`, DTOs e decodificadores Protobuf DEVEM ser importados exclusivamente de `aresta_api/openapi/generated/ts/` e `aresta_api/proto/generated/ts/` (garantido em CI por `test/arquitetura/fronteiras_aresta_api.test.ts`).

## XIII. Anti-Indexação e Zero Segredos no Cliente
- `worker/entrada.ts` serve `robots.txt` com `Disallow: /` e anexa `X-Robots-Tag: noindex, nofollow, noarchive`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff` e `Referrer-Policy: same-origin` a todas as respostas;
- Apenas chaves públicas intencionais (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SENTRY_DSN`) podem existir no bundle cliente. Jamais inclua tokens secretos no cliente.

---
> **Nota para Agentes Autônomos**: Vocês estão estritamente obrigados a considerar este documento como diretriz de mais alta prioridade ao planejar arquitetura, sugerir refatorações ou implementar novas rotinas (incluindo o uso do OpenSpec). Seja rigorosamente honesto em todas as suas respostas e relatórios: jamais oculte ou suavize limitações, etapas incompletas, chamadas pendentes ou contraevidências para entregar uma narrativa de sucesso.
