// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Biblioteca Fake determinística `test-only` para `InterfaceClientePainelApi`
 * cobrindo todas as 15 operações autenticadas do BFF `aresta-painel-api`.
 */

import type {
  MicroArquivoAvisosInmetR2,
  MicroArquivoPardigR2,
  MicroArquivoPrevisaoR2,
  MicroArquivoRadarCalibracaoR2,
  MicroArquivoTempoRealR2,
} from "../../aresta_api/openapi/generated/ts/clima_dinamico.ts";
import type {
  ContaPainel,
  ParametrosConsultaAnalyticsPainel,
  ParametrosConsultaErrosSentry,
  ParametrosConsultaPeriodoPainel,
  ParametrosListarDadosAbertos,
  ParametrosObjetoDadosAbertos,
  RequisicaoSalvarContaPainel,
  RespostaAnalyticsCroqui,
  RespostaAnalyticsPanorama,
  RespostaEpochAtualClima,
  RespostaErrosSentry,
  RespostaFeedbacksCroqui,
  RespostaListarContasPainel,
  RespostaListarDadosAbertos,
  RespostaListarEpochsClima,
  RespostaRevogarContaPainel,
  RespostaSaudeBackends,
  RespostaSaudeClimaPainel,
  RespostaSessaoPainel,
} from "../../aresta_api/openapi/generated/ts/painel.ts";
import { codificarCroqui } from "../../aresta_api/proto/generated/ts/croqui.ts";
import {
  codificarPrevisaoPicoDetalhada,
  NivelAlertaInmet_Enum,
} from "../../aresta_api/proto/generated/ts/dinamico.ts";
import { codificarIndice } from "../../aresta_api/proto/generated/ts/indice.ts";
import {
  ErroHttpPainel,
  type InterfaceClientePainelApi,
  type ParametrosEpochCompactadoClima,
} from "../../src/servicos/cliente_painel_api.ts";

const FONTES_13_IDS = [
  "cemaden",
  "rainviewer",
  "nasa_firms_inpe",
  "pardig",
  "inmet_avisos",
  "open_meteo_ecmwf_ifs",
  "open_meteo_ecmwf_aifs",
  "open_meteo_gfs",
  "open_meteo_icon",
  "open_meteo_ukmo",
  "met_norway",
  "open_meteo_gem",
  "weathernext_3",
];

async function comprimirJsonFake(valor: unknown): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(JSON.stringify(valor));
  const fonte = new ReadableStream<BufferSource>({
    start(controlador) {
      controlador.enqueue(bytes);
      controlador.close();
    },
  });
  const stream = fonte.pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class ClientePainelApiFake implements InterfaceClientePainelApi {
  public sessoesPorToken: Record<string, RespostaSessaoPainel> = {
    "jwt-admin": {
      autenticado: true,
      autorizado: true,
      papel: "admin",
      croquis_permitidos: [],
      email: "admin@arestaclimb.com",
    },
    "jwt-dev": {
      autenticado: true,
      autorizado: true,
      papel: "dev",
      croquis_permitidos: [],
      email: "dev@arestaclimb.com",
    },
    "jwt-autor": {
      autenticado: true,
      autorizado: true,
      papel: "autor_croqui",
      croquis_permitidos: ["br_mg_cipo"],
      email: "autor@arestaclimb.com",
    },
    "jwt-restrito": {
      autenticado: true,
      autorizado: false,
      papel: null,
      croquis_permitidos: [],
      email: "externo@exemplo.com",
    },
  };

  public contas: ContaPainel[] = [
    {
      id: "00000000-0000-4000-8000-000000000001",
      email_normalizado: "admin@arestaclimb.com",
      user_id: "u-admin",
      papel: "admin",
      ativo: true,
      protegido: false,
      croquis_permitidos: [],
      criado_em: "2026-12-01T00:00:00Z",
      atualizado_em: "2026-12-01T00:00:00Z",
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      email_normalizado: "autor@arestaclimb.com",
      user_id: "u-autor",
      papel: "autor_croqui",
      ativo: true,
      protegido: false,
      croquis_permitidos: ["br_mg_cipo"],
      criado_em: "2026-12-02T00:00:00Z",
      atualizado_em: "2026-12-02T00:00:00Z",
    },
  ];

  public erroSessaoForcado: ErroHttpPainel | null = null;
  public chamadasDadosAbertos = 0;
  public chamadasEpochCompactado: ParametrosEpochCompactadoClima[] = [];
  public chamadasPanorama: ParametrosConsultaAnalyticsPainel[] = [];
  public chamadasSentry: ParametrosConsultaErrosSentry[] = [];

  private sequenciaConta = 3;

  public obterSessao(token: string): Promise<RespostaSessaoPainel> {
    if (this.erroSessaoForcado) {
      return Promise.reject(this.erroSessaoForcado);
    }
    return Promise.resolve(
      this.sessoesPorToken[token] ?? {
        autenticado: true,
        autorizado: false,
        papel: null,
        croquis_permitidos: [],
        email: "sem-papel@arestaclimb.com",
      },
    );
  }

  public listarContas(_token: string): Promise<RespostaListarContasPainel> {
    return Promise.resolve({
      contas: this.contas.map((c) => ({ ...c, croquis_permitidos: [...c.croquis_permitidos] })),
      auditoria_recente: [
        {
          id: "aud-1",
          ocorrido_em: "2026-12-26T00:00:00Z",
          ator_user_id: "u-admin",
          alvo_conta_id: this.contas[0].id,
          alvo_email: "admin@arestaclimb.com",
          acao: "CONTA_CRIADA",
          detalhes: { papel: "admin" },
        },
      ],
    });
  }

  public salvarConta(
    _token: string,
    req: RequisicaoSalvarContaPainel,
  ): Promise<ContaPainel> {
    const emailNorm = req.email.trim().toLowerCase();
    const existente = this.contas.find((c) => c.email_normalizado === emailNorm);
    const agora = "2026-12-26T02:00:00Z";
    if (existente) {
      if (existente.protegido && (req.papel !== "admin" || req.ativo === false)) {
        return Promise.reject(
          new ErroHttpPainel(
            409,
            "ADMIN_PROTEGIDO",
            "Operação bloqueada: administrador protegido não pode ser removido, desativado ou rebaixado.",
          ),
        );
      }
      existente.papel = req.papel;
      existente.ativo = req.ativo ?? true;
      existente.croquis_permitidos = req.papel === "autor_croqui" ? [...req.croquis_permitidos] : [];
      existente.atualizado_em = agora;
      return Promise.resolve({ ...existente });
    }
    const nova: ContaPainel = {
      id: `00000000-0000-4000-8000-${String(this.sequenciaConta++).padStart(12, "0")}`,
      email_normalizado: emailNorm,
      user_id: null,
      papel: req.papel,
      ativo: req.ativo ?? true,
      protegido: false,
      croquis_permitidos: req.papel === "autor_croqui" ? [...req.croquis_permitidos] : [],
      criado_em: agora,
      atualizado_em: agora,
    };
    this.contas.push(nova);
    return Promise.resolve({ ...nova });
  }

  public revogarConta(
    _token: string,
    contaId: string,
  ): Promise<RespostaRevogarContaPainel> {
    const conta = this.contas.find((c) => c.id === contaId);
    if (!conta) {
      return Promise.reject(
        new ErroHttpPainel(404, "CONTA_NAO_ENCONTRADA", "Conta não encontrada."),
      );
    }
    if (conta.protegido) {
      return Promise.reject(
        new ErroHttpPainel(
          409,
          "ADMIN_PROTEGIDO",
          "Operação bloqueada: administrador protegido não pode ser removido, desativado ou rebaixado.",
        ),
      );
    }
    const adminsAtivos = this.contas.filter(
      (c) => c.papel === "admin" && c.ativo && c.user_id !== null && c.id !== contaId,
    );
    if (conta.papel === "admin" && conta.ativo && adminsAtivos.length === 0) {
      return Promise.reject(
        new ErroHttpPainel(
          409,
          "ULTIMO_ADMIN_ATIVO",
          "Operação bloqueada: deve permanecer ao menos um administrador ativo vinculado.",
        ),
      );
    }
    conta.ativo = false;
    return Promise.resolve({
      conta_id: contaId,
      revogada: true,
      atualizado_em: "2026-12-26T02:05:00Z",
    });
  }

  public obterSaudeBackends(
    _token: string,
    params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaSaudeBackends> {
    return Promise.resolve({
      inicio: params.inicio ?? "2026-12-20",
      fim: params.fim ?? "2026-12-26",
      resumo_alvos: [
        {
          alvo: "aresta-catalogo",
          uptime_pct: 99.9,
          latencia_media_ms: 42,
          latencia_p95_ms: 88,
          total_sondas: 100,
          sondas_ok: 100,
          ultimo_ok: true,
          ultimo_status: 200,
          ultimo_ts: "2026-12-26T00:00:00Z",
        },
        {
          alvo: "supabase-postgres",
          uptime_pct: 100,
          latencia_media_ms: 65,
          latencia_p95_ms: 120,
          total_sondas: 100,
          sondas_ok: 100,
          ultimo_ok: true,
          ultimo_status: 200,
          ultimo_ts: "2026-12-26T00:00:00Z",
        },
      ],
      logs_uptime: [
        {
          ts: "2026-12-26T00:00:00Z",
          alvos: { "aresta-catalogo": { ok: true, status: 200, ms: 42 } },
          db_bytes: 52_428_800,
        },
      ],
      logs_vm_gcp: [
        {
          ts: "2026-12-26T00:00:00Z",
          ram_pct: 48.2,
          disco_pct: 31.5,
          load_1m: 0.25,
          load_5m: 0.2,
          load_15m: 0.18,
          containers_saudaveis: 3,
          containers_degradados: [],
        },
      ],
      banco_supabase: {
        tamanho_banco_bytes: 52_428_800,
        maior_id_http_response: 200,
        maior_runid_cron: 90,
        falhas_http: [],
        falhas_cron: [],
        coletado_em: "2026-12-26T00:00:00Z",
      },
    });
  }

  public obterErrosSentry(
    _token: string,
    params: ParametrosConsultaErrosSentry,
  ): Promise<RespostaErrosSentry> {
    this.chamadasSentry.push({ ...params });
    return Promise.resolve({
      periodo: params.periodo ?? "7d",
      projeto: params.projeto ?? null,
      servico: params.servico ?? null,
      ambiente: params.ambiente ?? null,
      total_eventos: 12,
      serie: [
        { ts: "2026-12-25T00:00:00Z", projeto: "aresta-backend", quantidade: 5 },
        { ts: "2026-12-26T00:00:00Z", projeto: "aresta-backend", quantidade: 7 },
      ],
      issues_abertas: [
        {
          id: "iss-1",
          short_id: "ARESTA-BACKEND-1",
          titulo: "Timeout ao consultar fonte externa",
          projeto: "aresta-backend",
          servico: "painel-api",
          ambiente: "producao",
          nivel: "error",
          eventos: 12,
          usuarios_afetados: 2,
          primeira_vez: "2026-12-24T00:00:00Z",
          ultima_vez: "2026-12-26T00:00:00Z",
          permalink: "https://sentry.io/issues/iss-1/",
          github_issue_url: "https://github.com/aresta-climb/aresta_backend/issues/1",
        },
      ],
      projetos_disponiveis: ["aresta-app", "aresta-backend", "aresta-painel"],
      servicos_disponiveis: ["painel-api", "atualizar-dados-dinamicos"],
      gerado_em: "2026-12-26T01:00:00Z",
    });
  }

  public obterAnalyticsPanorama(
    _token: string,
    params: ParametrosConsultaAnalyticsPainel,
  ): Promise<RespostaAnalyticsPanorama> {
    this.chamadasPanorama.push({ ...params });
    const norm = params.normalizar_historico ?? true;
    const fator = norm ? 1 : 2;
    return Promise.resolve({
      inicio: params.inicio ?? "2026-11-29",
      fim: params.fim ?? "2026-12-26",
      historico_normalizado: norm,
      latencia_pendente_cadastro_ga4: true,
      fonte_ga4_indisponivel: null,
      umami_web: {
        pageviews: 640,
        visitantes: 280,
        visitas: 310,
        rejeicoes: 90,
        tempo_total_segundos: 14_200,
        paginas_principais: [{ chave: "/", rotulo: "/", valor: 400, percentual: 62.5 }],
        paises_principais: [{ chave: "BR", rotulo: "BR", valor: 600, percentual: 93.8 }],
      },
      umami_erro: null,
      umami_aresta_cc: {
        pageviews: 190,
        visitantes: 120,
        visitas: 135,
        rejeicoes: 35,
        tempo_total_segundos: 1_850,
        paginas_principais: [{ chave: "/c/br_mg_cipo", rotulo: "/c/br_mg_cipo", valor: 120, percentual: 63.2 }],
        paises_principais: [{ chave: "BR", rotulo: "BR", valor: 180, percentual: 94.7 }],
      },
      umami_aresta_cc_erro: null,
      escaladores_ativos: { valor_atual: 240, valor_anterior: 200, variacao_pct: 20 },
      tempo_sessao_segundos: { valor_atual: 210, valor_anterior: 180, variacao_pct: 16.7 },
      eventos_por_sessao: { valor_atual: 8.1, valor_anterior: 7.5, variacao_pct: 8 },
      croquis_abertos: { valor_atual: 160 * fator, valor_anterior: 120 * fator, variacao_pct: 33.3 },
      setores_visualizados: { valor_atual: 110 * fator, valor_anterior: 100 * fator, variacao_pct: 10 },
      escaladas_consultadas: { valor_atual: 95 * fator, valor_anterior: 80 * fator, variacao_pct: 18.8 },
      sessoes_por_dia: [{ data: "2026-12-25", valor: 55 }, { data: "2026-12-26", valor: 62 }],
      picos_mais_acessados: [
        {
          id_croqui: "br_mg_cipo",
          rotulo: "Serra do Cipó",
          sessoes: 80,
          aberturas: 110 * fator,
          percentual_sessoes: 64,
        },
      ],
      novos_escaladores_por_dia: [{ data: "2026-12-26", valor: 18 }],
      distribuicao_plataforma: [
        { chave: "Android", rotulo: "Android", valor: 190, percentual: 79.2 },
        { chave: "iOS", rotulo: "iOS", valor: 50, percentual: 20.8 },
      ],
      distribuicao_versao_por_dia: [
        { data: "2026-12-26", usuarios_por_versao: { "0.7.4": 180, "0.7.3": 60 } },
      ],
      uso_por_aba: [{ chave: "inicio", rotulo: "inicio", valor: 220, percentual: 55 }],
      aberturas_online_vs_offline: [
        { chave: "offline", rotulo: "offline", valor: 90 * fator, percentual: 56.3 },
        { chave: "online", rotulo: "online", valor: 70 * fator, percentual: 43.7 },
      ],
      origens_home: [
        { chave: "home_salvos_offline", rotulo: "home_salvos_offline", valor: 60 * fator, percentual: 100 },
      ],
      latencia_por_tier: [],
    });
  }

  public obterAnalyticsCroqui(
    _token: string,
    croquiId: string,
    params: ParametrosConsultaAnalyticsPainel,
  ): Promise<RespostaAnalyticsCroqui> {
    const norm = params.normalizar_historico ?? true;
    const fator = norm ? 1 : 2;
    return Promise.resolve({
      croqui_id: croquiId,
      nome_croqui: croquiId === "br_mg_cipo" ? "Serra do Cipó" : croquiId,
      inicio: params.inicio ?? "2026-11-29",
      fim: params.fim ?? "2026-12-26",
      historico_normalizado: norm,
      fonte_ga4_indisponivel: null,
      escaladores_no_pico: { valor_atual: 64, valor_anterior: 50, variacao_pct: 28 },
      tempo_engajamento_medio_segundos: { valor_atual: 145, valor_anterior: 130, variacao_pct: 11.5 },
      acoes_por_visita: { valor_atual: 4.2, valor_anterior: 3.8, variacao_pct: 10.5 },
      acessos_ao_croqui: { valor_atual: 80 * fator, valor_anterior: 60 * fator, variacao_pct: 33.3 },
      setores_explorados: { valor_atual: 45 * fator, valor_anterior: 40 * fator, variacao_pct: 12.5 },
      escaladas_consultadas: { valor_atual: 38 * fator, valor_anterior: 30 * fator, variacao_pct: 26.7 },
      top_setores: [{ chave: "Setor Gruta", rotulo: "Setor Gruta", valor: 30 * fator, percentual: 100 }],
      top_escaladas: [{ chave: "Via Clássica", rotulo: "Via Clássica", valor: 22 * fator, percentual: 100 }],
      sessoes_por_dia: [{ data: "2026-12-26", valor: 15 }],
      downloads_offline_por_dia: [{ data: "2026-12-26", valor: 7 }],
      online_vs_offline: [{ chave: "offline", rotulo: "offline", valor: 50 * fator, percentual: 62.5 }],
      origens_descoberta: [{ chave: "explorar", rotulo: "explorar", valor: 40 * fator, percentual: 50 }],
    });
  }

  public listarFeedbacksCroqui(
    _token: string,
    croquiId: string,
  ): Promise<RespostaFeedbacksCroqui> {
    return Promise.resolve({
      croqui_id: croquiId,
      total_abertos: 1,
      itens: [
        {
          numero: 77,
          titulo: `[Croqui | ${croquiId}] Revisar proteção da 3ª chapeleta`,
          criado_em: "2026-12-22T15:00:00Z",
          labels: ["feedback:croqui", `pico:${croquiId}`],
          html_url: "https://github.com/aresta-climb/aresta_db/issues/77",
          comentarios: 1,
        },
      ],
      consultado_em: "2026-12-26T01:00:00Z",
    });
  }

  public obterSaudeClima(
    _token: string,
    params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaSaudeClimaPainel> {
    return Promise.resolve({
      inicio: params.inicio ?? "2026-12-20",
      fim: params.fim ?? "2026-12-26",
      fontes: FONTES_13_IDS.map((id) => ({
        fonte_id: id,
        nome_exibicao: id,
        status_atual: id === "cemaden" ? "parcial" : "ok",
        uptime_pct: id === "cemaden" ? 92.5 : 100,
        total_ticks: 40,
        ticks_coleta: 12,
        ultima_rodada_utc: "2026-12-26T00:00:00Z",
        detalhe_atual: id === "cemaden" ? "UF MG lenta" : null,
        ...(id === "weathernext_3" ? { bytes_mes: 214_748_364_800 } : {}),
      })),
      logs_saude_clima: [
        {
          ts: "2026-12-26T00:03:00Z",
          duracao_ms: 2100,
          cpu_ms: 280,
          fontes: { cemaden: { status: "parcial", coletou: true } },
          ufs_falhas_cemaden: ["MG"],
        },
      ],
      cota_mensal_bigquery_bytes: 214_748_364_800,
      limite_mensal_bigquery_bytes: 1_099_511_627_776,
      ufs_falhas_cemaden: ["MG"],
      ultima_execucao_orquestrador: "2026-12-26T00:03:00Z",
    });
  }

  public listarEpochsClima(
    _token: string,
    _params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaListarEpochsClima> {
    return Promise.resolve({
      pontos: [
        {
          id: "br_mg_cipo",
          rotulo: "Serra do Cipó",
          escopo: "publico",
          tipo: "pico_publico",
          uf: "MG",
          latitude: -19.3,
          longitude: -43.6,
          altitude_m: 1100,
          estacao_cemaden_id: null,
          estacao_inmet_codigo: null,
          celulas_por_fonte: {
            open_meteo_ecmwf_ifs: "c_193_436",
            weathernext_3: "wn_193_436",
          },
        },
        {
          id: "est_cipo_1",
          rotulo: "Estação Cipó (Calibração)",
          escopo: "calibracao",
          tipo: "estacao_cemaden",
          uf: "MG",
          latitude: -19.31,
          longitude: -43.61,
          altitude_m: 1050,
          estacao_cemaden_id: 1001,
          estacao_inmet_codigo: null,
          celulas_por_fonte: {
            open_meteo_ecmwf_ifs: "c_193_436",
            weathernext_3: "wn_193_436",
          },
          escopo_por_fonte: {
            open_meteo_ecmwf_ifs: "publico",
            weathernext_3: "calibracao",
          },
        },
      ],
      dias: [
        {
          data_utc: "2026-12-26",
          camada: "atual",
          arquivos: [
            {
              camada: "atual",
              escopo: "publico",
              categoria: "indice_atual",
              fonte_id: null,
              coletado_em: "2026-12-26T00:00:00Z",
              chave_ou_caminho: "v1/indice.binarypb",
              pacote_cold: null,
              tamanho_bytes: null,
            },
          ],
        },
        {
          data_utc: "2026-12-25",
          camada: "hot",
          arquivos: [
            {
              camada: "hot",
              escopo: "publico",
              categoria: "previsao",
              fonte_id: "open_meteo_ecmwf_ifs",
              coletado_em: "2026-12-25T00:00:00Z",
              chave_ou_caminho:
                "v2/previsoes/ano=2026/mes=12/dia=25/open_meteo_ecmwf_ifs_20261225T000000Z.json.gz",
              pacote_cold: null,
              tamanho_bytes: 12_000,
            },
            {
              camada: "hot",
              escopo: "publico",
              categoria: "previsao",
              fonte_id: "weathernext_3",
              coletado_em: "2026-12-25T00:00:00Z",
              chave_ou_caminho:
                "v2/previsoes/ano=2026/mes=12/dia=25/weathernext_3_20261225T000000Z.json.gz",
              pacote_cold: null,
              tamanho_bytes: 18_000,
            },
            {
              camada: "hot",
              escopo: "publico",
              categoria: "tempo_real",
              fonte_id: "cemaden",
              coletado_em: "2026-12-25T01:00:00Z",
              chave_ou_caminho:
                "v2/observacoes/tempo_real/ano=2026/mes=12/dia=25/20261225T010000Z.json.gz",
              pacote_cold: null,
              tamanho_bytes: 9_000,
            },
            {
              camada: "hot",
              escopo: "calibracao",
              categoria: "radar_calibracao",
              fonte_id: "rainviewer",
              coletado_em: "2026-12-25T01:00:00Z",
              chave_ou_caminho:
                "v2/calibracao/observacoes/tempo_real/ano=2026/mes=12/dia=25/radar_20261225T010000Z.json.gz",
              pacote_cold: null,
              tamanho_bytes: 4_000,
            },
            {
              camada: "hot",
              escopo: "calibracao",
              categoria: "pardig",
              fonte_id: "pardig",
              coletado_em: "2026-12-25T01:00:00Z",
              chave_ou_caminho:
                "v2/calibracao/observacoes/pardig/ano=2026/mes=12/dia=25/20261225T0100Z.json.gz",
              pacote_cold: null,
              tamanho_bytes: 3_500,
            },
            {
              camada: "hot",
              escopo: "publico",
              categoria: "avisos_inmet",
              fonte_id: "inmet_avisos",
              coletado_em: "2026-12-25T01:00:00Z",
              chave_ou_caminho:
                "v2/observacoes/inmet_avisos/ano=2026/mes=12/dia=25/20261225T010000Z.json.gz",
              pacote_cold: null,
              tamanho_bytes: 1_500,
            },
          ],
        },
        {
          data_utc: "2026-12-01",
          camada: "cold",
          arquivos: [
            {
              camada: "cold",
              escopo: "calibracao",
              categoria: "previsao",
              fonte_id: "weathernext_3",
              coletado_em: "2026-12-01T00:00:00Z",
              chave_ou_caminho:
                "calibracao/previsoes/weathernext_3_20261201T000000Z.json.gz",
              pacote_cold: "calibracao",
              tamanho_bytes: 15_000,
            },
          ],
        },
      ],
      gerado_em: "2026-12-26T01:00:00Z",
    });
  }

  public obterEpochAtualClima(
    _token: string,
    params: { ponto_id?: string },
  ): Promise<RespostaEpochAtualClima> {
    return Promise.resolve({
      ponto_id: params.ponto_id ?? null,
      coletado_em: "2026-12-26T00:00:00Z",
      origem: "r2_dinamico",
      dados: {
        pico_id: params.ponto_id ?? "indice",
        series: [
          {
            fonte_id: "open_meteo_ecmwf_ifs",
            nome_fonte: "ECMWF IFS 0.25°",
            inicio_utc: "2026-12-26T00:00:00Z",
            passo_horas: 3,
            temp_c: [20, 22, 24],
            chuva_mm: [0, 0.5, 0],
          },
        ],
      },
    });
  }

  public async obterEpochCompactadoClima(
    _token: string,
    params: ParametrosEpochCompactadoClima,
  ): Promise<Uint8Array> {
    this.chamadasEpochCompactado.push({ ...params });
    const caminho = params.chave ?? params.arquivo ?? "";
    if (caminho.includes("radar_")) {
      const microRadar: MicroArquivoRadarCalibracaoR2 = {
        versao_schema: 2,
        data_utc: params.data ?? "2026-12-25",
        coletado_em: "2026-12-25T01:00:00Z",
        radar_por_ponto: {
          est_cipo_1: { coberto: true, baixa_altitude: false, taxa_mm_h: 2.1 },
        },
      };
      return await comprimirJsonFake(microRadar);
    }
    if (caminho.includes("/pardig/")) {
      const microPardig: MicroArquivoPardigR2 = {
        versao_schema: 2,
        data_utc: params.data ?? "2026-12-25",
        quadro_utc: "2026-12-25T01:00:00Z",
        coletado_em: "2026-12-25T01:05:00Z",
        escopo: "calibracao",
        precipitacao_mm_por_ponto: { est_cipo_1: 0.9 },
      };
      return await comprimirJsonFake(microPardig);
    }
    if (caminho.includes("inmet_avisos")) {
      const microInmet: MicroArquivoAvisosInmetR2 = {
        versao_schema: 2,
        data_utc: params.data ?? "2026-12-25",
        coletado_em: "2026-12-25T01:00:00Z",
        hash_avisos: "abc123",
        alertas: [],
      };
      return await comprimirJsonFake(microInmet);
    }
    if (caminho.includes("tempo_real")) {
      const microTr: MicroArquivoTempoRealR2 = {
        versao_schema: 2,
        data_utc: params.data ?? "2026-12-25",
        coletado_em: "2026-12-25T01:00:00Z",
        cemaden_nacional: {
          idestacao: [1001],
          mm_10m: [0.4],
          acc_1h: [1.8],
          acc_3h: [2.0],
          acc_6h: [2.0],
          acc_12h: [2.0],
          acc_24h: [2.0],
          acc_48h: [2.0],
          acc_72h: [2.0],
          acc_96h: [2.0],
          idade_min: [5],
          leitura_em: ["2026-12-25T00:55:00Z"],
          ufs_falhas: [],
        },
        radar_por_pico: {
          br_mg_cipo: { coberto: true, baixa_altitude: false, taxa_mm_h: 1.5 },
        },
        bolhas_incendio_resumo: null,
      };
      return await comprimirJsonFake(microTr);
    }
    const ehWeatherNext = caminho.includes("weathernext_3");
    const celula = params.celula_id ?? (ehWeatherNext ? "wn_193_436" : "c_193_436");
    const micro: MicroArquivoPrevisaoR2 = {
      versao_schema: 2,
      data_utc: params.data ?? "2026-12-25",
      coletado_em: "2026-12-25T00:00:00Z",
      fonte_id: ehWeatherNext ? "weathernext_3" : "open_meteo_ecmwf_ifs",
      grade_graus: ehWeatherNext ? 0.1 : 0.25,
      escopo: "publico",
      previsoes_por_celula: {
        [celula]: {
          fonte_id: ehWeatherNext ? "weathernext_3" : "open_meteo_ecmwf_ifs",
          nome_fonte: ehWeatherNext ? "WeatherNext 3" : "ECMWF IFS 0.25°",
          coletado_em: "2026-12-25T00:00:00Z",
          rodada_modelo_utc: "2026-12-25T00:00:00Z",
          inicio_utc: "2026-12-25T00:00:00Z",
          passo_horas: 1,
          horizonte_horas: 3,
          resolucao_nativa_horas: 1,
          latitude_celula: -19.3,
          longitude_celula: -43.6,
          altitude_modelo_m: 1100,
          temp_c: [21, 22, 23],
          chuva_mm: [0, 1.4, 0.2],
          ...(ehWeatherNext
            ? {
              temp_p10_c: [19, 20, 21],
              temp_p50_c: [21, 22, 23],
              temp_p90_c: [23, 24, 25],
              chuva_p10_mm: [0, 0.2, 0],
              chuva_p50_mm: [0, 1.4, 0.2],
              chuva_p90_mm: [0.5, 4.0, 1.0],
            }
            : {}),
        },
      },
    };
    return await comprimirJsonFake(micro);
  }

  public listarDadosAbertos(
    _token: string,
    params: ParametrosListarDadosAbertos,
  ): Promise<RespostaListarDadosAbertos> {
    this.chamadasDadosAbertos += 1;
    const prefixo = params.prefixo ?? "";
    if (params.bucket === "dinamico") {
      return Promise.resolve({
        bucket: "dinamico",
        prefixo,
        proximo_cursor: null,
        itens: [
          {
            chave: "v1/picos/br_mg_cipo/previsao.binarypb",
            nome: "previsao.binarypb",
            eh_pasta: false,
            tamanho_bytes: 2048,
            atualizado_em: "2026-12-26T00:00:00Z",
            etag: "e-prev",
          },
        ],
      });
    }
    if (prefixo === "v4/") {
      return Promise.resolve({
        bucket: "serving",
        prefixo,
        proximo_cursor: null,
        itens: [
          {
            chave: "v4/indice.binarypb",
            nome: "indice.binarypb",
            eh_pasta: false,
            tamanho_bytes: 1024,
            atualizado_em: "2026-12-26T00:00:00Z",
            etag: "e-idx",
          },
          {
            chave: "v4/br_mg_cipo/compilado.binarypb",
            nome: "compilado.binarypb",
            eh_pasta: false,
            tamanho_bytes: 4096,
            atualizado_em: "2026-12-26T00:00:00Z",
            etag: "e-cipo",
          },
        ],
      });
    }
    return Promise.resolve({
      bucket: "serving",
      prefixo,
      proximo_cursor: null,
      itens: [
        {
          chave: "v4/",
          nome: "v4",
          eh_pasta: true,
          tamanho_bytes: null,
          atualizado_em: null,
          etag: null,
        },
        {
          chave: "LICENCA.txt",
          nome: "LICENCA.txt",
          eh_pasta: false,
          tamanho_bytes: 24,
          atualizado_em: "2026-12-26T00:00:00Z",
          etag: "e-lic",
        },
        {
          chave: "v4/catalogo.db",
          nome: "catalogo.db",
          eh_pasta: false,
          tamanho_bytes: 512,
          atualizado_em: "2026-12-26T00:00:00Z",
          etag: "e-db",
        },
      ],
    });
  }

  public obterObjetoDadosAbertos(
    _token: string,
    params: ParametrosObjetoDadosAbertos,
  ): Promise<Uint8Array> {
    this.chamadasDadosAbertos += 1;
    if (params.chave === "LICENCA.txt") {
      return Promise.resolve(new TextEncoder().encode("Licença CC-BY-SA 4.0\n"));
    }
    if (params.chave.endsWith(".db")) {
      return Promise.resolve(new Uint8Array([83, 81, 76, 105, 116, 101]));
    }
    if (params.bucket === "dinamico") {
      return Promise.resolve(
        codificarPrevisaoPicoDetalhada({
          pico_id: "br_mg_cipo",
          gerado_em: "2026-12-26T00:00:00Z",
          alertas_inmet: [
            {
              id_aviso: "av-1",
              nivel: NivelAlertaInmet_Enum.PERIGO,
              evento: "Tempestade",
              inicio_utc: "2026-12-26T00:00:00Z",
              fim_utc: "2026-12-26T06:00:00Z",
              descricao: "Chuva forte",
              riscos: [],
            },
          ],
          series: [
            {
              fonte_id: "open_meteo_gfs",
              nome_fonte: "NOAA GFS",
              coletado_em: "2026-12-26T00:00:00Z",
              rodada_modelo_utc: "2026-12-26T00:00:00Z",
              inicio_utc: "2026-12-26T00:00:00Z",
              passo_horas: 1,
              horizonte_horas: 2,
              resolucao_nativa_horas: 1,
              temp_c: [21, Number.NaN],
              ponto_orvalho_c: [],
              umidade_pct: [],
              chuva_mm: [0, 1],
              prob_chuva_pct: [],
              vento_kmh: [],
              rajada_kmh: [],
              vento_dir_graus: [],
              radiacao_solar_wm2: [],
              codigo_wmo: [1, -1],
              indice_uv: [],
              indice_uv_ceu_limpo: [],
              neblina_pct: [],
            },
          ],
        }),
      );
    }
    if (params.chave.endsWith("compilado.binarypb")) {
      return Promise.resolve(
        codificarCroqui({
          uid: "uid-cipo",
          id: "br_mg_cipo",
          nome: "Serra do Cipó",
          cidade: "Santana do Riacho",
          estado: "MG",
          resumo: "Clássico mineiro",
          url_google_maps: "",
          caminho_thumbnail: "",
          creditos: [],
          publicar_croqui: true,
          idioma_original: "pt-BR",
          setores_ou_grupos: [],
          nome_associacao: "",
          url_filiacao_associacao: "",
          chave_pix_manutencao: "",
          patrocinadores: [],
          revisado_manualmente: true,
          revisado_bounding_circle: true,
          status_desenho_extraivel: 0,
          arquivos_externos: [],
          ultima_migracao: 1,
          descricao: "",
          picos: [],
          botoes: [],
        }),
      );
    }
    return Promise.resolve(
      codificarIndice({
        versao_catalogo: "2026-12-26",
        croquis: [
          {
            id: "br_mg_cipo",
            croqui_uid: "uid-cipo",
            nome: "Serra do Cipó",
            cidade: "Santana do Riacho",
            estado: "MG",
            caminho_relativo: "v4/br_mg_cipo/compilado.binarypb",
            checksum_sha256_croqui: "aaa",
            checksum_sha256_thumbnail: "bbb",
          },
          {
            id: "br_rj_urca",
            croqui_uid: "uid-urca",
            nome: "Morro da Urca",
            cidade: "Rio de Janeiro",
            estado: "RJ",
            caminho_relativo: "v4/br_rj_urca/compilado.binarypb",
            checksum_sha256_croqui: "ccc",
            checksum_sha256_thumbnail: "ddd",
          },
        ],
      }),
    );
  }
}
