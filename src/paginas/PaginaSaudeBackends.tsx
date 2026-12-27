// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Módulo 3: Saúde dos Backends, disponibilidade dos 13 alvos, métricas da VM GCP
 * e estado operacional do banco Supabase (janela máxima de 90 dias).
 */

import { useEffect, useState } from "react";
import type { RespostaSaudeBackends } from "../../aresta_api/openapi/generated/ts/painel.ts";
import { FiltroPeriodoPainel } from "../componentes/FiltroPeriodoPainel.tsx";
import {
  calcularIntervaloPadraoUtc,
  formatarBytes,
  formatarPercentual,
} from "../componentes/formatadores.ts";
import { GraficoEcharts } from "../componentes/GraficoEcharts.tsx";
import type { InterfaceClientePainelApi } from "../servicos/cliente_painel_api.ts";

export interface PropsPaginaSaudeBackends {
  token: string;
  api: InterfaceClientePainelApi;
}

/** Painel de disponibilidade de serviços, VM GCP e saúde do PostgreSQL Supabase. */
export function PaginaSaudeBackends({ token, api }: PropsPaginaSaudeBackends) {
  const intervaloPadrao = calcularIntervaloPadraoUtc(7);
  const [inicio, setInicio] = useState(intervaloPadrao.inicio);
  const [fim, setFim] = useState(intervaloPadrao.fim);
  const [dados, setDados] = useState<RespostaSaudeBackends | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    setErro(null);
    api
      .obterSaudeBackends(token, { inicio, fim })
      .then((resp) => {
        if (ativo) setDados(resp);
      })
      .catch((falha) => {
        if (ativo) setErro((falha as Error).message);
      });
    return () => {
      ativo = false;
    };
  }, [api, token, inicio, fim]);

  const degradados = dados
    ? dados.logs_vm_gcp.flatMap((log) => log.containers_degradados)
    : [];

  return (
    <section className="space-y-6">
      <header>
        <h2 className="text-xl font-bold text-white">Saúde dos Backends</h2>
        <p className="text-sm text-slate-400">
          Sondas sintéticas dos 13 alvos, métricas da VM GCP (Docker/Umami) e
          banco Supabase (limite de 90 dias).
        </p>
      </header>

      <FiltroPeriodoPainel
        inicio={inicio}
        fim={fim}
        maxDias={90}
        textoBotao="Atualizar"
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

      {dados && (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
            <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
              <thead className="bg-slate-950 uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Alvo</th>
                  <th className="px-4 py-3">Uptime</th>
                  <th className="px-4 py-3">Latência Média</th>
                  <th className="px-4 py-3">P95</th>
                  <th className="px-4 py-3">Último Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-200">
                {dados.resumo_alvos.map((alvo) => (
                  <tr key={alvo.alvo}>
                    <td className="px-4 py-2.5 font-mono">{alvo.alvo}</td>
                    <td className="px-4 py-2.5">
                      {formatarPercentual(alvo.uptime_pct)}
                    </td>
                    <td className="px-4 py-2.5">
                      {alvo.latencia_media_ms ?? "—"} ms
                    </td>
                    <td className="px-4 py-2.5">
                      {alvo.latencia_p95_ms ?? "—"} ms
                    </td>
                    <td className="px-4 py-2.5">
                      {alvo.ultimo_ok ? "OK" : "Falha"} ({alvo.ultimo_status ?? "—"})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h3 className="mb-2 text-sm font-semibold text-white">
                Latência Média e P95 por Alvo
              </h3>
              <GraficoEcharts
                titulo="Latência dos alvos de backend"
                opcao={{
                  tooltip: { trigger: "axis" },
                  legend: { textStyle: { color: "#cbd5e1" } },
                  xAxis: {
                    type: "category",
                    data: dados.resumo_alvos.map((a) => a.alvo),
                  },
                  yAxis: { type: "value" },
                  series: [
                    {
                      name: "Média (ms)",
                      type: "bar",
                      data: dados.resumo_alvos.map((a) => a.latencia_media_ms),
                    },
                    {
                      name: "P95 (ms)",
                      type: "bar",
                      data: dados.resumo_alvos.map((a) => a.latencia_p95_ms),
                    },
                  ],
                }}
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h3 className="mb-2 text-sm font-semibold text-white">
                VM GCP (RAM %, Disco % e Load 1m / 5m / 15m)
              </h3>
              <GraficoEcharts
                titulo="Recursos da VM GCP"
                opcao={{
                  tooltip: { trigger: "axis" },
                  legend: { textStyle: { color: "#cbd5e1" } },
                  xAxis: {
                    type: "category",
                    data: dados.logs_vm_gcp.map((l) => l.ts),
                  },
                  yAxis: { type: "value" },
                  series: [
                    {
                      name: "RAM (%)",
                      type: "line",
                      data: dados.logs_vm_gcp.map((l) => l.ram_pct),
                    },
                    {
                      name: "Disco (%)",
                      type: "line",
                      data: dados.logs_vm_gcp.map((l) => l.disco_pct),
                    },
                    {
                      name: "Load 1m",
                      type: "line",
                      data: dados.logs_vm_gcp.map((l) => l.load_1m),
                    },
                    {
                      name: "Load 5m",
                      type: "line",
                      data: dados.logs_vm_gcp.map((l) => l.load_5m),
                    },
                    {
                      name: "Load 15m",
                      type: "line",
                      data: dados.logs_vm_gcp.map((l) => l.load_15m),
                    },
                  ],
                }}
              />
              {degradados.length > 0 && (
                <div className="mt-3 rounded-lg border border-rose-700 bg-rose-950/60 p-3 text-xs text-rose-200">
                  Containers degradados:{" "}
                  {degradados
                    .map((c) => `${c.nome} (${c.estado})`)
                    .join(", ")}
                </div>
              )}
            </div>
          </div>

          {dados.banco_supabase && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h3 className="text-sm font-semibold text-white">
                Banco PostgreSQL Supabase
              </h3>
              <p className="mt-2 text-sm text-slate-300">
                Tamanho atual:{" "}
                <strong className="text-white">
                  {formatarBytes(dados.banco_supabase.tamanho_banco_bytes)}
                </strong>
              </p>

              {dados.banco_supabase.falhas_http.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-rose-200">
                  {dados.banco_supabase.falhas_http.map((f) => (
                    <li key={f.id} className="rounded bg-rose-950/50 px-3 py-1.5">
                      HTTP {f.status_code ?? "timeout"} — {f.error_msg ?? "erro"}
                    </li>
                  ))}
                </ul>
              )}

              {dados.banco_supabase.falhas_cron.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-amber-200">
                  {dados.banco_supabase.falhas_cron.map((c) => (
                    <li
                      key={c.runid}
                      className="rounded bg-amber-950/50 px-3 py-1.5"
                    >
                      Cron {c.jobname ?? c.jobid}: {c.status} —{" "}
                      {c.return_message ?? ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
