// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Módulo 1: Panorama Geral do Aresta (GA4 live + Umami Web),
 * substituindo a página geral do Looker Studio com toggle de normalização 2x -> 1x,
 * séries temporais alinhadas por data UTC e área 100% empilhada de versões.
 */

import { useEffect, useState } from "react";
import type {
  RespostaAnalyticsPanorama,
  ResumoUmamiWebPainel,
} from "../../aresta_api/openapi/generated/ts/painel.ts";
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
import type { InterfaceClientePainelApi } from "../servicos/cliente_painel_api.ts";

export interface PropsPaginaPanorama {
  token: string;
  api: InterfaceClientePainelApi;
  onSelecionarCroqui: (croquiId: string) => void;
}

function CartaoUmami({
  titulo,
  dados,
}: {
  titulo: string;
  dados: ResumoUmamiWebPainel;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
      <h3 className="text-sm font-semibold text-white">{titulo}</h3>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded bg-slate-950 p-2">
          <p className="text-xs text-slate-400">Pageviews</p>
          <p className="text-lg font-bold text-white">
            {formatarNumeroPtBr(dados.pageviews)}
          </p>
        </div>
        <div className="rounded bg-slate-950 p-2">
          <p className="text-xs text-slate-400">Visitantes</p>
          <p className="text-lg font-bold text-white">
            {formatarNumeroPtBr(dados.visitantes)}
          </p>
        </div>
        <div className="rounded bg-slate-950 p-2">
          <p className="text-xs text-slate-400">Visitas</p>
          <p className="text-lg font-bold text-white">
            {formatarNumeroPtBr(dados.visitas)}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Visão executiva de uso do app (GA4) e sites web (Umami). */
export function PaginaPanorama({
  token,
  api,
  onSelecionarCroqui,
}: PropsPaginaPanorama) {
  const intervaloPadrao = calcularIntervaloPadraoUtc(28);
  const [inicio, setInicio] = useState(intervaloPadrao.inicio);
  const [fim, setFim] = useState(intervaloPadrao.fim);
  const [normalizarHistorico, setNormalizarHistorico] = useState(true);
  const [dados, setDados] = useState<RespostaAnalyticsPanorama | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro(null);
    api
      .obterAnalyticsPanorama(token, {
        inicio,
        fim,
        normalizar_historico: normalizarHistorico,
      })
      .then((resp) => {
        if (ativo) setDados(resp);
      })
      .catch((falha) => {
        if (ativo) setErro((falha as Error).message);
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [api, token, inicio, fim, normalizarHistorico]);

  const datasSessoes = dados
    ? unirDatasOrdenadas(dados.sessoes_por_dia, dados.novos_escaladores_por_dia)
    : [];
  const mapaSessoes = new Map(
    (dados?.sessoes_por_dia ?? []).map((p) => [p.data, p.valor]),
  );
  const mapaNovos = new Map(
    (dados?.novos_escaladores_por_dia ?? []).map((p) => [p.data, p.valor]),
  );

  const versoes = dados
    ? Array.from(
        new Set(
          dados.distribuicao_versao_por_dia.flatMap((d) =>
            Object.keys(d.usuarios_por_versao),
          ),
        ),
      )
    : [];

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-white">
            Panorama Geral do Aresta
          </h2>
          <p className="text-sm text-slate-400">
            Telemetria GA4 em tempo real do aplicativo e audiência web do Umami.
          </p>
        </div>
        {dados && (
          <span className="rounded-full border border-emerald-700 bg-emerald-950/60 px-3 py-1 text-xs font-medium text-emerald-300">
            {dados.historico_normalizado
              ? "Histórico normalizado (2x → 1x)"
              : "Histórico bruto (sem normalização)"}
          </span>
        )}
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

      {carregando && !dados && (
        <p className="text-sm text-slate-400">
          Carregando panorama de analytics...
        </p>
      )}

      {dados && (
        <>
          {dados.fonte_ga4_indisponivel && (
            <div className="rounded-lg border border-amber-700 bg-amber-950/50 p-3 text-sm text-amber-200">
              Fonte GA4 indisponível: {dados.fonte_ga4_indisponivel}
            </div>
          )}

          {dados.umami_erro && (
            <div className="rounded-lg border border-amber-700 bg-amber-950/50 p-3 text-sm text-amber-200">
              Erro ao consultar Umami (arestaclimb.com): {dados.umami_erro}
            </div>
          )}

          {dados.umami_aresta_cc_erro && (
            <div className="rounded-lg border border-amber-700 bg-amber-950/50 p-3 text-sm text-amber-200">
              Erro ao consultar Umami (aresta.cc): {dados.umami_aresta_cc_erro}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                rotulo: "Escaladores Ativos",
                valor: formatarNumeroPtBr(dados.escaladores_ativos.valor_atual),
                variacao: formatarVariacaoPct(
                  dados.escaladores_ativos.variacao_pct,
                ),
              },
              {
                rotulo: "Tempo Médio de Sessão",
                valor: formatarDuracaoSegundos(
                  dados.tempo_sessao_segundos.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  dados.tempo_sessao_segundos.variacao_pct,
                ),
              },
              {
                rotulo: "Eventos por Sessão",
                valor: formatarNumeroPtBr(dados.eventos_por_sessao.valor_atual),
                variacao: formatarVariacaoPct(
                  dados.eventos_por_sessao.variacao_pct,
                ),
              },
              {
                rotulo: "Croquis Abertos",
                valor: formatarNumeroPtBr(dados.croquis_abertos.valor_atual),
                variacao: formatarVariacaoPct(
                  dados.croquis_abertos.variacao_pct,
                ),
              },
              {
                rotulo: "Setores Visualizados",
                valor: formatarNumeroPtBr(
                  dados.setores_visualizados.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  dados.setores_visualizados.variacao_pct,
                ),
              },
              {
                rotulo: "Escaladas Consultadas",
                valor: formatarNumeroPtBr(
                  dados.escaladas_consultadas.valor_atual,
                ),
                variacao: formatarVariacaoPct(
                  dados.escaladas_consultadas.variacao_pct,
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
                Sessões e Novos Escaladores por Dia
              </h3>
              <GraficoEcharts
                titulo="Sessões por dia"
                opcao={{
                  tooltip: { trigger: "axis" },
                  legend: { textStyle: { color: "#cbd5e1" } },
                  xAxis: { type: "category", data: datasSessoes },
                  yAxis: { type: "value" },
                  series: [
                    {
                      name: "Sessões",
                      type: "line",
                      data: datasSessoes.map((d) => mapaSessoes.get(d) ?? null),
                    },
                    {
                      name: "Novos escaladores",
                      type: "line",
                      data: datasSessoes.map((d) => mapaNovos.get(d) ?? null),
                    },
                  ],
                }}
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h3 className="mb-2 text-sm font-semibold text-white">
                Distribuição por Plataforma
              </h3>
              <GraficoEcharts
                titulo="Distribuição por plataforma"
                opcao={{
                  tooltip: { trigger: "item" },
                  series: [
                    {
                      type: "pie",
                      radius: ["40%", "70%"],
                      data: dados.distribuicao_plataforma.map((item) => ({
                        name: item.rotulo,
                        value: item.valor,
                      })),
                    },
                  ],
                }}
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h3 className="mb-2 text-sm font-semibold text-white">
                Adoção de Versões por Dia (100% empilhado)
              </h3>
              <GraficoEcharts
                titulo="Adoção de versões"
                opcao={{
                  tooltip: { trigger: "axis" },
                  legend: { textStyle: { color: "#cbd5e1" } },
                  xAxis: {
                    type: "category",
                    data: dados.distribuicao_versao_por_dia.map((d) => d.data),
                  },
                  yAxis: { type: "value", max: 100 },
                  series: versoes.map((versao) => ({
                    name: versao,
                    type: "line",
                    stack: "versoes",
                    areaStyle: {},
                    data: dados.distribuicao_versao_por_dia.map((d) => {
                      const totalDia = Object.values(
                        d.usuarios_por_versao,
                      ).reduce((acc, v) => acc + v, 0);
                      const qtd = d.usuarios_por_versao[versao] ?? 0;
                      return totalDia > 0 ? Number(((qtd / totalDia) * 100).toFixed(1)) : null;
                    }),
                  })),
                }}
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h3 className="mb-2 text-sm font-semibold text-white">
                Online vs Offline e Uso por Aba
              </h3>
              <GraficoEcharts
                titulo="Online vs Offline"
                opcao={{
                  tooltip: { trigger: "axis" },
                  xAxis: {
                    type: "category",
                    data: [
                      ...dados.aberturas_online_vs_offline.map((i) => i.rotulo),
                      ...dados.uso_por_aba.map((i) => `Aba: ${i.rotulo}`),
                    ],
                  },
                  yAxis: { type: "value" },
                  series: [
                    {
                      type: "bar",
                      data: [
                        ...dados.aberturas_online_vs_offline.map(
                          (i) => i.valor,
                        ),
                        ...dados.uso_por_aba.map((i) => i.valor),
                      ],
                    },
                  ],
                }}
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-3 text-sm font-semibold text-white">
                  Picos Mais Acessados
                </h3>
                <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                  <thead className="text-slate-400">
                    <tr>
                      <th className="py-2">Croqui</th>
                      <th className="py-2">Sessões</th>
                      <th className="py-2">Aberturas</th>
                      <th className="py-2">% Sessões</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-200">
                    {dados.picos_mais_acessados.map((pico) => (
                      <tr key={pico.id_croqui}>
                        <td className="py-2">
                          <button
                            type="button"
                            onClick={() => onSelecionarCroqui(pico.id_croqui)}
                            className="font-medium text-emerald-400 hover:underline"
                          >
                            {pico.rotulo}
                          </button>
                        </td>
                        <td className="py-2">
                          {formatarNumeroPtBr(pico.sessoes)}
                        </td>
                        <td className="py-2">
                          {formatarNumeroPtBr(pico.aberturas)}
                        </td>
                        <td className="py-2">
                          {formatarPercentual(pico.percentual_sessoes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="text-sm font-semibold text-white">
                  Origens na Home (Carrosséis e Busca)
                </h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {dados.origens_home.map((origem) => (
                    <li
                      key={origem.chave}
                      className="flex justify-between rounded bg-slate-950 px-3 py-1.5"
                    >
                      <span className="font-mono">{origem.rotulo}</span>
                      <span>
                        {formatarNumeroPtBr(origem.valor)} (
                        {formatarPercentual(origem.percentual)})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="text-sm font-semibold text-white">
                  Latência de Abertura por Tier de Dispositivo
                </h3>
                {dados.latencia_pendente_cadastro_ga4 ? (
                  <p className="mt-2 rounded bg-slate-950 p-3 text-xs text-amber-300">
                    Latência pendente de cadastro no GA4 (métrica personalizada{" "}
                    <code>duracao_ms</code> ainda sem registros).
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1 text-xs text-slate-300">
                    {dados.latencia_por_tier.map((item) => (
                      <li
                        key={item.tier_dispositivo}
                        className="flex justify-between rounded bg-slate-950 px-3 py-1.5"
                      >
                        <span>{item.tier_dispositivo}</span>
                        <span>
                          {item.media_ms} ms ({item.amostras} amostras)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {dados.umami_web && (
                <CartaoUmami
                  titulo="Site Institucional — arestaclimb.com (Umami)"
                  dados={dados.umami_web}
                />
              )}

              {dados.umami_aresta_cc && (
                <CartaoUmami
                  titulo="App Links — aresta.cc (Umami)"
                  dados={dados.umami_aresta_cc}
                />
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
