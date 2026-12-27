// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Cliente HTTP tipado do Painel Aresta consumindo 100% das rotas e DTOs gerados em
 * `aresta_api/openapi/generated/ts/painel.ts` (zero rotas hardcoded).
 */

import {
  type ContaPainel,
  type ErroApiPainel,
  type ParametrosConsultaAnalyticsPainel,
  type ParametrosConsultaErrosSentry,
  type ParametrosConsultaPeriodoPainel,
  type ParametrosConteudoEpochClima,
  type ParametrosListarDadosAbertos,
  type ParametrosObjetoDadosAbertos,
  type RequisicaoSalvarContaPainel,
  type RespostaAnalyticsCroqui,
  type RespostaAnalyticsPanorama,
  type RespostaEpochAtualClima,
  type RespostaErrosSentry,
  type RespostaFeedbacksCroqui,
  type RespostaListarContasPainel,
  type RespostaListarDadosAbertos,
  type RespostaListarEpochsClima,
  type RespostaRevogarContaPainel,
  type RespostaSaudeBackends,
  type RespostaSaudeClimaPainel,
  type RespostaSessaoPainel,
  ROTA_LISTAR_CONTAS_PAINEL,
  ROTA_LISTAR_DADOS_ABERTOS,
  ROTA_LISTAR_EPOCHS_CLIMA,
  ROTA_LISTAR_FEEDBACKS_CROQUI,
  ROTA_OBTER_ANALYTICS_CROQUI,
  ROTA_OBTER_ANALYTICS_PANORAMA,
  ROTA_OBTER_CONTEUDO_EPOCH_CLIMA,
  ROTA_OBTER_ERROS_SENTRY,
  ROTA_OBTER_OBJETO_DADOS_ABERTOS,
  ROTA_OBTER_SAUDE_BACKENDS,
  ROTA_OBTER_SAUDE_CLIMA_PAINEL,
  ROTA_OBTER_SESSAO_PAINEL,
  ROTA_REVOGAR_CONTA_PAINEL,
  ROTA_SALVAR_CONTA_PAINEL,
} from "../../aresta_api/openapi/generated/ts/painel.ts";
import {
  type InterfaceRelatorSentryPainel,
  reportarErroPainel,
} from "./telemetria_sentry.ts";

/** Erro HTTP tipado devolvido pelo BFF `aresta-painel-api`. */
export class ErroHttpPainel extends Error {
  public readonly status: number;
  public readonly codigo: string;

  constructor(status: number, codigo: string, mensagem: string) {
    super(mensagem);
    this.name = "ErroHttpPainel";
    this.status = status;
    this.codigo = codigo;
  }
}

export type ParametrosEpochCompactadoClima = Omit<
  ParametrosConteudoEpochClima,
  "camada"
> & { camada: "hot" | "cold" };

export interface InterfaceClientePainelApi {
  obterSessao(token: string): Promise<RespostaSessaoPainel>;
  listarContas(token: string): Promise<RespostaListarContasPainel>;
  salvarConta(token: string, req: RequisicaoSalvarContaPainel): Promise<ContaPainel>;
  revogarConta(token: string, contaId: string): Promise<RespostaRevogarContaPainel>;
  obterSaudeBackends(
    token: string,
    params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaSaudeBackends>;
  obterErrosSentry(
    token: string,
    params: ParametrosConsultaErrosSentry,
  ): Promise<RespostaErrosSentry>;
  obterAnalyticsPanorama(
    token: string,
    params: ParametrosConsultaAnalyticsPainel,
  ): Promise<RespostaAnalyticsPanorama>;
  obterAnalyticsCroqui(
    token: string,
    croquiId: string,
    params: ParametrosConsultaAnalyticsPainel,
  ): Promise<RespostaAnalyticsCroqui>;
  listarFeedbacksCroqui(
    token: string,
    croquiId: string,
  ): Promise<RespostaFeedbacksCroqui>;
  obterSaudeClima(
    token: string,
    params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaSaudeClimaPainel>;
  listarEpochsClima(
    token: string,
    params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaListarEpochsClima>;
  obterEpochAtualClima(
    token: string,
    params: { ponto_id?: string },
  ): Promise<RespostaEpochAtualClima>;
  obterEpochCompactadoClima(
    token: string,
    params: ParametrosEpochCompactadoClima,
  ): Promise<Uint8Array>;
  listarDadosAbertos(
    token: string,
    params: ParametrosListarDadosAbertos,
  ): Promise<RespostaListarDadosAbertos>;
  obterObjetoDadosAbertos(
    token: string,
    params: ParametrosObjetoDadosAbertos,
  ): Promise<Uint8Array>;
}

function anexarQuery(
  rota: string,
  params: Record<string, string | boolean | null | undefined>,
): string {
  const qs = new URLSearchParams();
  for (const [chave, valor] of Object.entries(params)) {
    if (valor !== undefined && valor !== null && String(valor).length > 0) {
      qs.set(chave, String(valor));
    }
  }
  const texto = qs.toString();
  return texto.length > 0 ? `${rota}?${texto}` : rota;
}

/** Implementação HTTP de produção sobre `fetch` apontando na mesma origem (`PAINEL_API`). */
export class ClientePainelApiHttp implements InterfaceClientePainelApi {
  private readonly fetchFn: typeof fetch;
  private readonly relatorSentry?: InterfaceRelatorSentryPainel;

  constructor(opcoes: {
    fetchFn?: typeof fetch;
    relatorSentry?: InterfaceRelatorSentryPainel;
  } = {}) {
    this.fetchFn = opcoes.fetchFn ?? globalThis.fetch.bind(globalThis);
    this.relatorSentry = opcoes.relatorSentry;
  }

  public obterSessao(token: string): Promise<RespostaSessaoPainel> {
    return this.requisitarJson(ROTA_OBTER_SESSAO_PAINEL, token);
  }

  public listarContas(token: string): Promise<RespostaListarContasPainel> {
    return this.requisitarJson(ROTA_LISTAR_CONTAS_PAINEL, token);
  }

  public salvarConta(
    token: string,
    req: RequisicaoSalvarContaPainel,
  ): Promise<ContaPainel> {
    return this.requisitarJson(ROTA_SALVAR_CONTA_PAINEL, token, {
      method: "PUT",
      body: JSON.stringify(req),
    });
  }

  public revogarConta(
    token: string,
    contaId: string,
  ): Promise<RespostaRevogarContaPainel> {
    const rota = ROTA_REVOGAR_CONTA_PAINEL.replace(
      "{conta_id}",
      encodeURIComponent(contaId),
    );
    return this.requisitarJson(rota, token, { method: "DELETE" });
  }

  public obterSaudeBackends(
    token: string,
    params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaSaudeBackends> {
    return this.requisitarJson(
      anexarQuery(ROTA_OBTER_SAUDE_BACKENDS, { ...params }),
      token,
    );
  }

  public obterErrosSentry(
    token: string,
    params: ParametrosConsultaErrosSentry,
  ): Promise<RespostaErrosSentry> {
    return this.requisitarJson(
      anexarQuery(ROTA_OBTER_ERROS_SENTRY, { ...params }),
      token,
    );
  }

  public obterAnalyticsPanorama(
    token: string,
    params: ParametrosConsultaAnalyticsPainel,
  ): Promise<RespostaAnalyticsPanorama> {
    return this.requisitarJson(
      anexarQuery(ROTA_OBTER_ANALYTICS_PANORAMA, { ...params }),
      token,
    );
  }

  public obterAnalyticsCroqui(
    token: string,
    croquiId: string,
    params: ParametrosConsultaAnalyticsPainel,
  ): Promise<RespostaAnalyticsCroqui> {
    const rota = ROTA_OBTER_ANALYTICS_CROQUI.replace(
      "{croqui_id}",
      encodeURIComponent(croquiId),
    );
    return this.requisitarJson(anexarQuery(rota, { ...params }), token);
  }

  public listarFeedbacksCroqui(
    token: string,
    croquiId: string,
  ): Promise<RespostaFeedbacksCroqui> {
    const rota = ROTA_LISTAR_FEEDBACKS_CROQUI.replace(
      "{croqui_id}",
      encodeURIComponent(croquiId),
    );
    return this.requisitarJson(rota, token);
  }

  public obterSaudeClima(
    token: string,
    params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaSaudeClimaPainel> {
    return this.requisitarJson(
      anexarQuery(ROTA_OBTER_SAUDE_CLIMA_PAINEL, { ...params }),
      token,
    );
  }

  public listarEpochsClima(
    token: string,
    params: ParametrosConsultaPeriodoPainel,
  ): Promise<RespostaListarEpochsClima> {
    return this.requisitarJson(
      anexarQuery(ROTA_LISTAR_EPOCHS_CLIMA, { ...params }),
      token,
    );
  }

  public obterEpochAtualClima(
    token: string,
    params: { ponto_id?: string },
  ): Promise<RespostaEpochAtualClima> {
    return this.requisitarJson(
      anexarQuery(ROTA_OBTER_CONTEUDO_EPOCH_CLIMA, {
        camada: "atual",
        ponto_id: params.ponto_id,
      }),
      token,
    );
  }

  public obterEpochCompactadoClima(
    token: string,
    params: ParametrosEpochCompactadoClima,
  ): Promise<Uint8Array> {
    return this.requisitarBinario(
      anexarQuery(ROTA_OBTER_CONTEUDO_EPOCH_CLIMA, { ...params }),
      token,
    );
  }

  public listarDadosAbertos(
    token: string,
    params: ParametrosListarDadosAbertos,
  ): Promise<RespostaListarDadosAbertos> {
    return this.requisitarJson(
      anexarQuery(ROTA_LISTAR_DADOS_ABERTOS, { ...params }),
      token,
    );
  }

  public obterObjetoDadosAbertos(
    token: string,
    params: ParametrosObjetoDadosAbertos,
  ): Promise<Uint8Array> {
    return this.requisitarBinario(
      anexarQuery(ROTA_OBTER_OBJETO_DADOS_ABERTOS, { ...params }),
      token,
    );
  }

  private async executarFetch(
    url: string,
    token: string,
    init?: RequestInit,
  ): Promise<Response> {
    const cabecalhos = new Headers(init?.headers);
    cabecalhos.set("Authorization", `Bearer ${token}`);
    if (init?.body) {
      cabecalhos.set("Content-Type", "application/json");
    }

    let resposta: Response;
    try {
      resposta = await this.fetchFn(url, { ...init, headers: cabecalhos });
    } catch (erroRede) {
      reportarErroPainel(erroRede, { url }, this.relatorSentry);
      throw erroRede;
    }

    if (!resposta.ok) {
      let codigo = `HTTP_${resposta.status}`;
      let mensagem = `Erro HTTP ${resposta.status} ao consultar ${url}.`;
      try {
        const corpo = (await resposta.json()) as Partial<ErroApiPainel>;
        if (typeof corpo.codigo === "string") codigo = corpo.codigo;
        if (typeof corpo.erro === "string") mensagem = corpo.erro;
      } catch {
        // Mantém fallback com status HTTP real
      }
      const erro = new ErroHttpPainel(resposta.status, codigo, mensagem);
      if (resposta.status >= 500) {
        reportarErroPainel(erro, { url, status: resposta.status }, this.relatorSentry);
      }
      throw erro;
    }
    return resposta;
  }

  private async requisitarJson<T>(
    url: string,
    token: string,
    init?: RequestInit,
  ): Promise<T> {
    const resposta = await this.executarFetch(url, token, init);
    return (await resposta.json()) as T;
  }

  private async requisitarBinario(
    url: string,
    token: string,
  ): Promise<Uint8Array> {
    const resposta = await this.executarFetch(url, token);
    return new Uint8Array(await resposta.arrayBuffer());
  }
}
