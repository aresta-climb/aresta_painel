// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Módulo 4: Saúde Climática das 13 Fontes (90 dias, BigQuery e UFs CEMADEN) e
 * Explorador de Epochs em 3 Camadas (365 dias, JSON `atual` vs `.json.gz` `hot`/`cold`
 * descomprimido no navegador com sobreposição multi-modelo alinhada por timestamp UTC,
 * WeatherNext 3 P10/P50/P90 em temperatura e chuva, e observações reais do ponto).
 */

import type { EChartsCoreOption } from "echarts/core";
import { useEffect, useState } from "react";
import type {
  MicroArquivoPardigR2,
  MicroArquivoPrevisaoR2,
  MicroArquivoRadarCalibracaoR2,
  MicroArquivoTempoRealR2,
} from "../../aresta_api/openapi/generated/ts/clima_dinamico.ts";
import type {
  DiaEpochsClima,
  RespostaListarEpochsClima,
  RespostaSaudeClimaPainel,
  ResumoPontoClimaPainel,
} from "../../aresta_api/openapi/generated/ts/painel.ts";
import { FiltroPeriodoPainel } from "../componentes/FiltroPeriodoPainel.tsx";
import {
  baixarTextoComoArquivo,
  calcularIntervaloPadraoUtc,
  formatarBytes,
  formatarPercentual,
} from "../componentes/formatadores.ts";
import { GraficoEcharts } from "../componentes/GraficoEcharts.tsx";
import { descomprimirJsonGzip } from "../decodificadores/descompressor_gzip.ts";
import {
  ErroHttpPainel,
  type InterfaceClientePainelApi,
} from "../servicos/cliente_painel_api.ts";
import {
  type InterfaceRelatorSentryPainel,
  reportarErroPainel,
} from "../servicos/telemetria_sentry.ts";

export interface PropsPaginaClimaObservabilidade {
  token: string;
  api: InterfaceClientePainelApi;
  relatorSentry?: InterfaceRelatorSentryPainel;
}

interface SerieGraficoClima {
  nome_fonte: string;
  inicio_utc: string;
  passo_horas: number;
  temp_c?: (number | null)[];
  chuva_mm?: (number | null)[];
  temp_p10_c?: (number | null)[];
  temp_p50_c?: (number | null)[];
  temp_p90_c?: (number | null)[];
  chuva_p10_mm?: (number | null)[];
  chuva_p50_mm?: (number | null)[];
  chuva_p90_mm?: (number | null)[];
}

interface ObservacaoSobreposta {
  rotulo: string;
  instanteUtc: string;
  chuvaMm: number | null;
}

function formatarInstanteUtc(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")}Z`;
}

function extrairObservacaoDoArquivo(
  categoria: string,
  payload: Record<string, unknown>,
  ponto?: ResumoPontoClimaPainel,
): ObservacaoSobreposta | null {
  if (!ponto) return null;
  if (categoria === "tempo_real") {
    const tr = payload as unknown as MicroArquivoTempoRealR2;
    const instante = formatarInstanteUtc(Date.parse(tr.coletado_em));
    if (ponto.estacao_cemaden_id != null) {
      const idx = tr.cemaden_nacional.idestacao.indexOf(ponto.estacao_cemaden_id);
      return idx >= 0 ? { rotulo: `CEMADEN (${ponto.estacao_cemaden_id})`, instanteUtc: instante, chuvaMm: tr.cemaden_nacional.acc_1h[idx] ?? null } : null;
    }
    const obsRadar = tr.radar_por_pico[ponto.id];
    return obsRadar ? { rotulo: "Radar Pico (mm/h)", instanteUtc: instante, chuvaMm: obsRadar.taxa_mm_h ?? null } : null;
  }
  if (categoria === "radar_calibracao") {
    const rc = payload as unknown as MicroArquivoRadarCalibracaoR2;
    const obs = rc.radar_por_ponto[ponto.id];
    return obs
      ? {
          rotulo: "Radar Calibração (mm/h)",
          instanteUtc: formatarInstanteUtc(Date.parse(rc.coletado_em)),
          chuvaMm: obs.taxa_mm_h ?? null,
        }
      : null;
  }
  if (categoria === "pardig") {
    const pardig = payload as unknown as MicroArquivoPardigR2;
    return {
      rotulo: "PARDIG (mm)",
      instanteUtc: formatarInstanteUtc(Date.parse(pardig.quadro_utc)),
      chuvaMm: pardig.precipitacao_mm_por_ponto[ponto.id] ?? null,
    };
  }
  return null;
}

function alinharValoresNoEixo(
  inicioUtc: string,
  passoHoras: number,
  valores: (number | null)[] | undefined,
  eixoUtc: string[],
): (number | null)[] {
  const baseMs = Date.parse(inicioUtc);
  const mapa = new Map<string, number | null>();
  (valores ?? []).forEach((valor, idx) => {
    mapa.set(formatarInstanteUtc(baseMs + idx * passoHoras * 3_600_000), valor);
  });
  return eixoUtc.map((instante) => mapa.get(instante) ?? null);
}

function montarOpcaoGraficoModelos(
  series: SerieGraficoClima[],
  observacoes: ObservacaoSobreposta[],
): EChartsCoreOption {
  const instantes = new Set<string>();
  for (const serie of series) {
    const baseMs = Date.parse(serie.inicio_utc);
    const totalPassos = Math.max(
      (serie.temp_c ?? []).length,
      (serie.chuva_mm ?? []).length,
    );
    for (let i = 0; i < totalPassos; i += 1) {
      instantes.add(formatarInstanteUtc(baseMs + i * serie.passo_horas * 3_600_000));
    }
  }
  for (const obs of observacoes) {
    instantes.add(obs.instanteUtc);
  }
  const eixoUtc = Array.from(instantes).sort();
  const linhas: Array<Record<string, unknown>> = [];

  for (const serie of series) {
    linhas.push({
      name: `${serie.nome_fonte} — Temp (°C)`,
      type: "line",
      data: alinharValoresNoEixo(
        serie.inicio_utc,
        serie.passo_horas,
        serie.temp_c,
        eixoUtc,
      ),
    });
    if (serie.temp_p10_c && serie.temp_p90_c) {
      linhas.push(
        {
          name: `${serie.nome_fonte} Temp P10 (°C)`,
          type: "line",
          lineStyle: { type: "dashed" },
          data: alinharValoresNoEixo(
            serie.inicio_utc,
            serie.passo_horas,
            serie.temp_p10_c,
            eixoUtc,
          ),
        },
        {
          name: `${serie.nome_fonte} Temp P50 (°C)`,
          type: "line",
          data: alinharValoresNoEixo(
            serie.inicio_utc,
            serie.passo_horas,
            serie.temp_p50_c ?? serie.temp_c,
            eixoUtc,
          ),
        },
        {
          name: `${serie.nome_fonte} Temp P90 (°C)`,
          type: "line",
          lineStyle: { type: "dashed" },
          data: alinharValoresNoEixo(
            serie.inicio_utc,
            serie.passo_horas,
            serie.temp_p90_c,
            eixoUtc,
          ),
        },
      );
    }
    linhas.push({
      name: `${serie.nome_fonte} — Chuva (mm)`,
      type: "bar",
      data: alinharValoresNoEixo(
        serie.inicio_utc,
        serie.passo_horas,
        serie.chuva_mm,
        eixoUtc,
      ),
    });
    if (serie.chuva_p10_mm && serie.chuva_p90_mm) {
      linhas.push(
        {
          name: `${serie.nome_fonte} Chuva P10 (mm)`,
          type: "line",
          lineStyle: { type: "dashed" },
          data: alinharValoresNoEixo(
            serie.inicio_utc,
            serie.passo_horas,
            serie.chuva_p10_mm,
            eixoUtc,
          ),
        },
        {
          name: `${serie.nome_fonte} Chuva P50 (mm)`,
          type: "line",
          data: alinharValoresNoEixo(
            serie.inicio_utc,
            serie.passo_horas,
            serie.chuva_p50_mm ?? serie.chuva_mm,
            eixoUtc,
          ),
        },
        {
          name: `${serie.nome_fonte} Chuva P90 (mm)`,
          type: "line",
          lineStyle: { type: "dashed" },
          data: alinharValoresNoEixo(
            serie.inicio_utc,
            serie.passo_horas,
            serie.chuva_p90_mm,
            eixoUtc,
          ),
        },
      );
    }
  }

  for (const obs of observacoes) {
    linhas.push({
      name: `Obs: ${obs.rotulo}`,
      type: "line",
      data: eixoUtc.map((t) => (t === obs.instanteUtc ? obs.chuvaMm : null)),
    });
  }

  return {
    tooltip: { trigger: "axis" },
    legend: { textStyle: { color: "#cbd5e1" } },
    xAxis: { type: "category", data: eixoUtc },
    yAxis: { type: "value" },
    series: linhas,
  };
}

/** Observabilidade climática: saúde das 13 fontes e explorador interativo de epochs. */
export function PaginaClimaObservabilidade({
  token,
  api,
  relatorSentry,
}: PropsPaginaClimaObservabilidade) {
  const [subAba, setSubAba] = useState<"saude" | "epochs">("saude");

  const padraoSaude = calcularIntervaloPadraoUtc(7);
  const [inicioSaude, setInicioSaude] = useState(padraoSaude.inicio);
  const [fimSaude, setFimSaude] = useState(padraoSaude.fim);
  const [saude, setSaude] = useState<RespostaSaudeClimaPainel | null>(null);

  const padraoEpochs = calcularIntervaloPadraoUtc(30);
  const [inicioEpochs, setInicioEpochs] = useState(padraoEpochs.inicio);
  const [fimEpochs, setFimEpochs] = useState(padraoEpochs.fim);
  const [epochs, setEpochs] = useState<RespostaListarEpochsClima | null>(null);
  const [pontoId, setPontoId] = useState("");
  const [seriesSobrepostas, setSeriesSobrepostas] = useState<
    SerieGraficoClima[]
  >([]);
  const [observacoesSobrepostas, setObservacoesSobrepostas] = useState<
    ObservacaoSobreposta[]
  >([]);
  const [jsonBruto, setJsonBruto] = useState<string | null>(null);
  const [tituloInspecao, setTituloInspecao] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (subAba !== "saude") return;
    let ativo = true;
    setErro(null);
    api
      .obterSaudeClima(token, { inicio: inicioSaude, fim: fimSaude })
      .then((resp) => {
        if (ativo) setSaude(resp);
      })
      .catch((falha) => {
        if (ativo) setErro((falha as Error).message);
      });
    return () => {
      ativo = false;
    };
  }, [api, token, subAba, inicioSaude, fimSaude]);

  useEffect(() => {
    if (subAba !== "epochs") return;
    let ativo = true;
    setErro(null);
    api
      .listarEpochsClima(token, { inicio: inicioEpochs, fim: fimEpochs })
      .then((resp) => {
        if (!ativo) return;
        setEpochs(resp);
        setPontoId((atual) => atual || resp.pontos[0]?.id || "");
      })
      .catch((falha) => {
        if (ativo) setErro((falha as Error).message);
      });
    return () => {
      ativo = false;
    };
  }, [api, token, subAba, inicioEpochs, fimEpochs]);

  async function executarInspecaoEpoch(acao: () => Promise<void>): Promise<void> {
    setErro(null);
    try {
      await acao();
    } catch (falha) {
      if (!(falha instanceof ErroHttpPainel)) {
        reportarErroPainel(
          falha,
          { modulo: "clima_epochs", pontoId },
          relatorSentry,
        );
      }
      setErro((falha as Error).message);
    }
  }

  function aoAbrirAtual(dia: DiaEpochsClima): void {
    void executarInspecaoEpoch(async () => {
      const resp = await api.obterEpochAtualClima(token, {
        ponto_id: pontoId || undefined,
      });
      const seriesAtuais = Array.isArray(resp.dados.series) ? (resp.dados.series as SerieGraficoClima[]) : [];
      setSeriesSobrepostas(seriesAtuais);
      setObservacoesSobrepostas([]);
      setTituloInspecao(`Epoch atual (${dia.data_utc})`);
      setJsonBruto(JSON.stringify(resp, null, 2));
    });
  }

  function aoSobreporDiaCompactado(dia: DiaEpochsClima): void {
    void executarInspecaoEpoch(async () => {
      const ponto = epochs?.pontos.find((p) => p.id === pontoId);
      const camada = dia.camada === "cold" ? "cold" : "hot";
      const payloads: unknown[] = [];
      const series: SerieGraficoClima[] = [];
      const observacoes: ObservacaoSobreposta[] = [];

      for (const arq of dia.arquivos) {
        const fonteId = arq.fonte_id ?? undefined;
        const celulaId = fonteId ? ponto?.celulas_por_fonte[fonteId] : undefined;
        const escopoPrimario =
          (fonteId ? ponto?.escopo_por_fonte?.[fonteId] : undefined) ??
          arq.escopo;

        const bytesGz = await api.obterEpochCompactadoClima(token, {
          camada,
          chave: camada === "hot" ? arq.chave_ou_caminho : undefined,
          data: dia.data_utc,
          pacote: arq.pacote_cold ?? undefined,
          arquivo: camada === "cold" ? arq.chave_ou_caminho : undefined,
          fonte_id: fonteId,
          celula_id: celulaId,
          escopo_primario: escopoPrimario,
        });
        const payload = await descomprimirJsonGzip<Record<string, unknown>>(
          bytesGz,
        );
        payloads.push(payload);
        if (arq.categoria === "previsao") {
          const micro = payload as unknown as MicroArquivoPrevisaoR2;
          const serieCelula = celulaId ? micro.previsoes_por_celula[celulaId] : undefined;
          if (serieCelula) {
            series.push(serieCelula);
          }
        } else {
          const obs = extrairObservacaoDoArquivo(arq.categoria, payload, ponto);
          if (obs) {
            observacoes.push(obs);
          }
        }
      }

      setSeriesSobrepostas(series);
      setObservacoesSobrepostas(observacoes);
      setTituloInspecao(`Sobreposição ${camada.toUpperCase()} (${dia.data_utc})`);
      setJsonBruto(JSON.stringify(payloads, null, 2));
    });
  }

  const pctBigQuery =
    saude?.cota_mensal_bigquery_bytes != null &&
    saude.limite_mensal_bigquery_bytes
      ? Math.min(
          100,
          (saude.cota_mensal_bigquery_bytes /
            saude.limite_mensal_bigquery_bytes) *
            100,
        )
      : 0;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">
            Observabilidade Climática
          </h2>
          <p className="text-sm text-slate-400">
            Monitoramento das 13 fontes meteorológicas e inspeção de epochs
            atuais, hot (R2) e cold (Google Drive).
          </p>
        </div>

        <div role="tablist" className="flex gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={subAba === "saude"}
            onClick={() => setSubAba("saude")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              subAba === "saude"
                ? "bg-emerald-600 text-white"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            Saúde das 13 Fontes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subAba === "epochs"}
            onClick={() => setSubAba("epochs")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              subAba === "epochs"
                ? "bg-emerald-600 text-white"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            Explorador de Epochs
          </button>
        </div>
      </header>

      {erro && (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/60 p-3 text-sm text-rose-200"
        >
          {erro}
        </div>
      )}

      {subAba === "saude" && (
        <div className="space-y-6">
          <FiltroPeriodoPainel
            inicio={inicioSaude}
            fim={fimSaude}
            maxDias={90}
            textoBotao="Atualizar"
            onAplicar={(novoInicio, novoFim) => {
              setInicioSaude(novoInicio);
              setFimSaude(novoFim);
            }}
          />

          {saude && (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                  <h3 className="text-sm font-semibold text-white">
                    Cota Mensal BigQuery (WeatherNext 3)
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    {formatarBytes(saude.cota_mensal_bigquery_bytes)} /{" "}
                    {formatarBytes(saude.limite_mensal_bigquery_bytes)} (
                    {formatarPercentual(pctBigQuery)})
                  </p>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${pctBigQuery}%` }}
                    />
                  </div>
                </div>

                {saude.ufs_falhas_cemaden.length > 0 && (
                  <div className="rounded-xl border border-amber-700 bg-amber-950/50 p-4 text-sm text-amber-200">
                    UFs com falha no CEMADEN:{" "}
                    {saude.ufs_falhas_cemaden.join(", ")}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <GraficoEcharts
                  titulo="Uptime das 13 fontes climáticas"
                  opcao={{
                    tooltip: { trigger: "axis" },
                    xAxis: {
                      type: "category",
                      data: saude.fontes.map((f) => f.fonte_id),
                    },
                    yAxis: { type: "value", max: 100 },
                    series: [
                      {
                        name: "Uptime (%)",
                        type: "bar",
                        data: saude.fontes.map((f) => f.uptime_pct),
                      },
                    ],
                  }}
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
                <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                  <thead className="bg-slate-950 uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Fonte</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Uptime</th>
                      <th className="px-4 py-3">Coletas / Ticks</th>
                      <th className="px-4 py-3">Detalhe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-200">
                    {saude.fontes.map((fonte) => (
                      <tr key={fonte.fonte_id}>
                        <td className="px-4 py-2 font-mono">{fonte.fonte_id}</td>
                        <td className="px-4 py-2">{fonte.status_atual}</td>
                        <td className="px-4 py-2">
                          {formatarPercentual(fonte.uptime_pct)}
                        </td>
                        <td className="px-4 py-2">
                          {fonte.ticks_coleta} / {fonte.total_ticks}
                        </td>
                        <td className="px-4 py-2 text-slate-400">
                          {fonte.detalhe_atual ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {subAba === "epochs" && (
        <div className="space-y-6">
          <FiltroPeriodoPainel
            inicio={inicioEpochs}
            fim={fimEpochs}
            maxDias={365}
            textoBotao="Carregar epochs"
            onAplicar={(novoInicio, novoFim) => {
              setInicioEpochs(novoInicio);
              setFimEpochs(novoFim);
            }}
          />

          {epochs && (
            <>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <label
                  htmlFor="seletor-ponto-clima"
                  className="block text-xs font-medium text-slate-300"
                >
                  Ponto monitorado
                </label>
                <select
                  id="seletor-ponto-clima"
                  value={pontoId}
                  onChange={(e) => setPontoId(e.target.value)}
                  className="mt-1 w-full max-w-md rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  {epochs.pontos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.rotulo} ({p.escopo})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {epochs.dias.map((dia) => (
                  <article
                    key={`${dia.camada}-${dia.data_utc}`}
                    className="rounded-xl border border-slate-800 bg-slate-900 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-semibold text-white">
                        {dia.data_utc}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs uppercase text-emerald-300">
                        {dia.camada}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {dia.arquivos.length} arquivo(s) catalogado(s)
                    </p>
                    <div className="mt-3">
                      {dia.camada === "atual" ? (
                        <button
                          type="button"
                          onClick={() => aoAbrirAtual(dia)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                        >
                          Abrir atual ({dia.data_utc})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => aoSobreporDiaCompactado(dia)}
                          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
                        >
                          Sobrepor dia {dia.data_utc}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>

              {seriesSobrepostas.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                  <h3 className="mb-2 text-sm font-semibold text-white">
                    {tituloInspecao}
                  </h3>
                  <GraficoEcharts
                    titulo="Sobreposição de modelos climáticos"
                    opcao={montarOpcaoGraficoModelos(
                      seriesSobrepostas,
                      observacoesSobrepostas,
                    )}
                  />
                </div>
              )}

              {jsonBruto && (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      Dados Brutos — {tituloInspecao}
                    </h3>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void navigator.clipboard.writeText(jsonBruto)
                        }
                        className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        Copiar JSON
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          baixarTextoComoArquivo(
                            jsonBruto,
                            "epoch-clima.json",
                            "application/json;charset=utf-8",
                          )
                        }
                        className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        Baixar JSON
                      </button>
                    </div>
                  </div>
                  <pre className="mt-3 max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-200">
                    {jsonBruto}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
