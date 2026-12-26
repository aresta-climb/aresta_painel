// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Módulo 2: Detalhes por Croqui + Feedbacks Abertos (`[Croqui]` no GitHub).
 *
 * Para `admin`/`dev`, carrega o catálogo completo de croquis a partir de
 * `v4/indice.binarypb` (`serving`); para `autor_croqui`, utiliza estritamente
 * `croquisPermitidos` sem jamais acionar rotas de Dados Abertos.
 */

import { useEffect, useState } from "react";
import type {
  RespostaAnalyticsCroqui,
  RespostaFeedbacksCroqui,
} from "../../aresta_api/openapi/generated/ts/painel.ts";
import { decodificarIndice } from "../../aresta_api/proto/generated/ts/indice.ts";
import { FiltroPeriodoPainel } from "../componentes/FiltroPeriodoPainel.tsx";
import {
  calcularIntervaloPadraoUtc,
  formatarDuracaoSegundos,
  formatarNumeroPtBr,
  formatarPercentual,
  formatarVariacaoPct,
  unirDatasOrdenadas,
} from "../componentes/formatadores.ts";
import { GraficoEcharts } from "../componentes/GraficoEcharts.tsx";
import {
  ErroHttpPainel,
  type InterfaceClientePainelApi,
} from "../servicos/cliente_painel_api.ts";
import {
  type InterfaceRelatorSentryPainel,
  reportarErroPainel,
} from "../servicos/telemetria_sentry.ts";

export interface PropsPaginaDetalhesCroqui {
  token: string;
  api: InterfaceClientePainelApi;
  papel: "admin" | "dev" | "autor_croqui";
  croquisPermitidos: string[];
  croquiInicial?: string;
  relatorSentry?: InterfaceRelatorSentryPainel;
}

interface OpcaoCroqui {
  id: string;
  nome: string;
}

/** Relatório detalhado de desempenho e feedbacks abertos por croqui. */
export function PaginaDetalhesCroqui({
  token,
  api,
  papel,
  croquisPermitidos,
  croquiInicial,
  relatorSentry,
}: PropsPaginaDetalhesCroqui) {
  const intervaloPadrao = calcularIntervaloPadraoUtc(28);
  const [opcoes, setOpcoes] = useState<OpcaoCroqui[]>(() =>
    croquisPermitidos.map((id) => ({ id, nome: id })),
  );
  const [croquiSelecionado, setCroquiSelecionado] = useState<string>(
    croquiInicial ?? croquisPermitidos[0] ?? "",
  );
  const [inicio, setInicio] = useState(intervaloPadrao.inicio);
  const [fim, setFim] = useState(intervaloPadrao.fim);
  const [normalizarHistorico, setNormalizarHistorico] = useState(true);
  const [analytics, setAnalytics] = useState<RespostaAnalyticsCroqui | null>(
    null,
  );
  const [feedbacks, setFeedbacks] = useState<RespostaFeedbacksCroqui | null>(
    null,
  );
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (croquiInicial) {
      setCroquiSelecionado(croquiInicial);
    }
  }, [croquiInicial]);

  useEffect(() => {
    if (papel === "autor_croqui") {
      setOpcoes(croquisPermitidos.map((id) => ({ id, nome: id })));
      setCroquiSelecionado((atual) => atual || croquisPermitidos[0] || "");
      return;
    }

    let ativo = true;
    api
      .obterObjetoDadosAbertos(token, {
        bucket: "serving",
        chave: "v4/indice.binarypb",
      })
      .then((bytes) => {
        if (!ativo) return;
        const indice = decodificarIndice(bytes);
        const lista = indice.croquis.map((c) => ({ id: c.id, nome: c.nome }));
        setOpcoes(lista);
        setCroquiSelecionado((atual) => atual || lista[0]?.id || "");
      })
      .catch((falha) => {
        if (!(falha instanceof ErroHttpPainel)) {
          reportarErroPainel(falha, { modulo: "detalhes_croqui_catalogo" }, relatorSentry);
        }
        if (ativo) setErro((falha as Error).message);
      });
    return () => {
      ativo = false;
    };
  }, [api, token, papel, croquisPermitidos, relatorSentry]);

  useEffect(() => {
    if (!croquiSelecionado) {
      return;
    }
    let ativo = true;
    setErro(null);
    Promise.all([
      api.obterAnalyticsCroqui(token, croquiSelecionado, {
        inicio,
        fim,
        normalizar_historico: normalizarHistorico,
      }),
      api.listarFeedbacksCroqui(token, croquiSelecionado),
    ])
      .then(([respAnalytics, respFeedbacks]) => {
        if (!ativo) return;
        setAnalytics(respAnalytics);
        setFeedbacks(respFeedbacks);
      })
      .catch((falha) => {
        if (ativo) setErro((falha as Error).message);
      });
    return () => {
      ativo = false;
    };
  }, [api, token, croquiSelecionado, inicio, fim, normalizarHistorico]);

  if (papel === "autor_croqui" && croquisPermitidos.length === 0) {
    return (
      <section className="rounded-xl border border-amber-700 bg-slate-900 p-6 text-slate-200">
        <h2 className="text-lg font-bold text-amber-300">
          Nenhum croqui vinculado
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Sua conta de autor ainda não possui croquis atribuídos. Solicite o
          vínculo a um administrador.
        </p>
      </section>
    );
  }

  const datasSerie = analytics
    ? unirDatasOrdenadas(
        analytics.sessoes_por_dia,
        analytics.downloads_offline_por_dia,
      )
    : [];
  const mapaSessoes = new Map(
    (analytics?.sessoes_por_dia ?? []).map((p) => [p.data, p.valor]),
  );
  const mapaDownloads = new Map(
    (analytics?.downloads_offline_por_dia ?? []).map((p) => [p.data, p.valor]),
  );

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Detalhes por Croqui</h2>
          <p className="text-sm text-slate-400">
            Engajamento com escopo de sessão corrigido e feedbacks comunitários
            abertos.
          </p>
        </div>

        <div>
          <label
            htmlFor="seletor-croqui-detalhes"
            className="block text-xs font-medium text-slate-300"
          >
            Selecionar croqui
          </label>
          <select
            id="seletor-croqui-detalhes"
            value={croquiSelecionado}
            onChange={(e) => setCroquiSelecionado(e.target.value)}
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
          >
            {opcoes.map((opcao) => (
              <option key={opcao.id} value={opcao.id}>
                {opcao.nome} ({opcao.id})
              </option>
            ))}
          </select>
        </div>
      </header>

      <FiltroPeriodoPainel
        inicio={inicio}
        fim={fim}
        maxDias={730}
        mostrarNormalizacao={true}
        normalizarHistorico={normalizarHistorico}
        onAlternarNormalizacao={setNormalizarHistorico}
        onAplicar={(novoInicio, novoFim) => {
          setInicio(novoInicio);
          setFim(novoFim);
        }}
      />

      {erro && (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/60 p-3 text-sm text-rose-200"
        >
          {erro}
        </div>
      )}

      {analytics && (
        <>
          {analytics.fonte_ga4_indisponivel && (
            <div className="rounded-lg border border-amber-700 bg-amber-950/50 p-3 text-sm text-amber-200">
              Fonte GA4 indisponível: {analytics.fonte_ga4_indisponivel}
            </div>
          )}

          <p className="text-sm text-emerald-300">
            Croqui em análise:{" "}
            <strong>{analytics.nome_croqui ?? analytics.croqui_id}</strong>
          </p>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                rotulo: "Escaladores no Pico",
                valor: formatarNumeroPtBr(
                  analytics.escaladores_no_pico.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  analytics.escaladores_no_pico.variacao_pct,
                ),
              },
              {
                rotulo: "Engajamento Médio",
                valor: formatarDuracaoSegundos(
                  analytics.tempo_engajamento_medio_segundos.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  analytics.tempo_engajamento_medio_segundos.variacao_pct,
                ),
              },
              {
                rotulo: "Ações por Visita",
                valor: formatarNumeroPtBr(
                  analytics.acoes_por_visita.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  analytics.acoes_por_visita.variacao_pct,
                ),
              },
              {
                rotulo: "Acessos ao Croqui",
                valor: formatarNumeroPtBr(
                  analytics.acessos_ao_croqui.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  analytics.acessos_ao_croqui.variacao_pct,
                ),
              },
              {
                rotulo: "Setores Explorados",
                valor: formatarNumeroPtBr(
                  analytics.setores_explorados.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  analytics.setores_explorados.variacao_pct,
                ),
              },
              {
                rotulo: "Escaladas Consultadas",
                valor: formatarNumeroPtBr(
                  analytics.escaladas_consultadas.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  analytics.escaladas_consultadas.variacao_pct,
                ),
              },
            ].map((card) => (
              <article
                key={card.rotulo}
                className="rounded-xl border border-slate-800 bg-slate-900 p-4"
              >
                <p className="text-xs text-slate-400">{card.rotulo}</p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {card.valor}
                </p>
                <p className="mt-1 text-xs text-emerald-400">
                  vs. período anterior: {card.variacao}
                </p>
              </article>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h3 className="mb-2 text-sm font-semibold text-white">
                Sessões e Downloads Offline por Dia
              </h3>
              <GraficoEcharts
                titulo="Sessões e downloads offline por dia"
                opcao={{
                  tooltip: { trigger: "axis" },
                  legend: { textStyle: { color: "#cbd5e1" } },
                  xAxis: { type: "category", data: datasSerie },
                  yAxis: { type: "value" },
                  series: [
                    {
                      name: "Sessões",
                      type: "line",
                      data: datasSerie.map((d) => mapaSessoes.get(d) ?? null),
                    },
                    {
                      name: "Downloads offline",
                      type: "bar",
                      data: datasSerie.map((d) => mapaDownloads.get(d) ?? null),
                    },
                  ],
                }}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="text-sm font-semibold text-white">Top Setores</h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {analytics.top_setores.map((item) => (
                    <li
                      key={item.chave}
                      className="flex justify-between rounded bg-slate-950 px-2.5 py-1.5"
                    >
                      <span>{item.rotulo}</span>
                      <span>{formatarNumeroPtBr(item.valor)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="text-sm font-semibold text-white">
                  Top Escaladas
                </h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {analytics.top_escaladas.map((item) => (
                    <li
                      key={item.chave}
                      className="flex justify-between rounded bg-slate-950 px-2.5 py-1.5"
                    >
                      <span>{item.rotulo}</span>
                      <span>{formatarNumeroPtBr(item.valor)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="text-sm font-semibold text-white">
                  Online vs Offline
                </h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {analytics.online_vs_offline.map((item) => (
                    <li
                      key={item.chave}
                      className="flex justify-between rounded bg-slate-950 px-2.5 py-1.5"
                    >
                      <span>{item.rotulo}</span>
                      <span>
                        {formatarNumeroPtBr(item.valor)} (
                        {formatarPercentual(item.percentual)})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="text-sm font-semibold text-white">
                  Origens de Descoberta
                </h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {analytics.origens_descoberta.map((item) => (
                    <li
                      key={item.chave}
                      className="flex justify-between rounded bg-slate-950 px-2.5 py-1.5"
                    >
                      <span>{item.rotulo}</span>
                      <span>
                        {formatarNumeroPtBr(item.valor)} (
                        {formatarPercentual(item.percentual)})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </>
      )}

      {feedbacks && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 className="text-sm font-semibold text-white">
            Feedbacks Abertos da Comunidade ({feedbacks.total_abertos})
          </h3>
          <ul className="mt-3 space-y-2 text-xs">
            {feedbacks.itens.map((item) => (
              <li
                key={item.numero}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-950 p-3 text-slate-200"
              >
                <a
                  href={item.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-emerald-400 hover:underline"
                >
                  #{item.numero} — {item.titulo}
                </a>
                <span className="text-slate-400">
                  {item.comentarios} comentário(s) •{" "}
                  {item.criado_em.slice(0, 10)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
