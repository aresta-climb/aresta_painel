// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Módulo 5: Taxa de Erros e Issues Abertas no Sentry filtráveis por período,
 * projeto, serviço/worker e ambiente.
 */

import { type FormEvent, useEffect, useState } from "react";
import type {
  ParametrosConsultaErrosSentry,
  RespostaErrosSentry,
} from "../../aresta_api/openapi/generated/ts/painel.ts";
import { formatarNumeroPtBr } from "../componentes/formatadores.ts";
import { GraficoEcharts } from "../componentes/GraficoEcharts.tsx";
import type { InterfaceClientePainelApi } from "../servicos/cliente_painel_api.ts";

export interface PropsPaginaErrosSentry {
  token: string;
  api: InterfaceClientePainelApi;
}

/** Monitoramento centralizado de erros Sentry em todos os projetos do ecossistema. */
export function PaginaErrosSentry({ token, api }: PropsPaginaErrosSentry) {
  const [periodo, setPeriodo] = useState("7d");
  const [projeto, setProjeto] = useState("");
  const [servico, setServico] = useState("");
  const [ambiente, setAmbiente] = useState<"" | "producao" | "teste" | "dev">("");
  const [filtrosAplicados, setFiltrosAplicados] =
    useState<ParametrosConsultaErrosSentry>({ periodo: "7d" });

  const [dados, setDados] = useState<RespostaErrosSentry | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    setErro(null);
    api
      .obterErrosSentry(token, filtrosAplicados)
      .then((resp) => {
        if (ativo) setDados(resp);
      })
      .catch((falha) => {
        if (ativo) setErro((falha as Error).message);
      });
    return () => {
      ativo = false;
    };
  }, [api, token, filtrosAplicados]);

  function aoFiltrar(evento: FormEvent): void {
    evento.preventDefault();
    setFiltrosAplicados({
      periodo,
      projeto: projeto || undefined,
      servico: servico || undefined,
      ambiente: ambiente || undefined,
    });
  }

  return (
    <section className="space-y-6">
      <header>
        <h2 className="text-xl font-bold text-white">Taxa de Erros (Sentry)</h2>
        <p className="text-sm text-slate-400">
          Volume de exceções e issues abertas por projeto, serviço e ambiente.
        </p>
      </header>

      <form
        onSubmit={aoFiltrar}
        className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-800 bg-slate-900 p-4"
      >
        <div>
          <label
            htmlFor="filtro-sentry-periodo"
            className="block text-xs font-medium text-slate-300"
          >
            Período
          </label>
          <select
            id="filtro-sentry-periodo"
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
          >
            <option value="24h">24h</option>
            <option value="7d">7 dias</option>
            <option value="14d">14 dias</option>
            <option value="30d">30 dias</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="filtro-sentry-projeto"
            className="block text-xs font-medium text-slate-300"
          >
            Projeto
          </label>
          <select
            id="filtro-sentry-projeto"
            value={projeto}
            onChange={(e) => setProjeto(e.target.value)}
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
          >
            <option value="">Todos</option>
            {(dados?.projetos_disponiveis ?? []).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filtro-sentry-servico"
            className="block text-xs font-medium text-slate-300"
          >
            Serviço
          </label>
          <select
            id="filtro-sentry-servico"
            value={servico}
            onChange={(e) => setServico(e.target.value)}
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
          >
            <option value="">Todos</option>
            {(dados?.servicos_disponiveis ?? []).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filtro-sentry-ambiente"
            className="block text-xs font-medium text-slate-300"
          >
            Ambiente
          </label>
          <select
            id="filtro-sentry-ambiente"
            value={ambiente}
            onChange={(e) =>
              setAmbiente(e.target.value as "" | "producao" | "teste" | "dev")
            }
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
          >
            <option value="">Todos</option>
            <option value="producao">producao</option>
            <option value="teste">teste</option>
            <option value="dev">dev</option>
          </select>
        </div>

        <button
          type="submit"
          className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-500"
        >
          Filtrar
        </button>
      </form>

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
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h3 className="mb-2 text-sm font-semibold text-white">
              Total de eventos no período:{" "}
              {formatarNumeroPtBr(dados.total_eventos)}
            </h3>
            <GraficoEcharts
              titulo="Taxa de erros Sentry"
              opcao={{
                tooltip: { trigger: "axis" },
                xAxis: {
                  type: "category",
                  data: dados.serie.map((p) => p.ts),
                },
                yAxis: { type: "value" },
                series: [
                  {
                    name: "Eventos",
                    type: "bar",
                    data: dados.serie.map((p) => p.quantidade),
                  },
                ],
              }}
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
            <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
              <thead className="bg-slate-950 uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Issue</th>
                  <th className="px-4 py-3">Projeto / Serviço</th>
                  <th className="px-4 py-3">Eventos</th>
                  <th className="px-4 py-3">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-200">
                {dados.issues_abertas.map((issue) => (
                  <tr key={issue.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-mono text-emerald-300">
                        {issue.short_id}
                      </p>
                      <p className="text-slate-200">{issue.titulo}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      {issue.projeto} / {issue.servico ?? "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      {formatarNumeroPtBr(issue.eventos)}
                    </td>
                    <td className="px-4 py-2.5 space-x-3">
                      <a
                        href={issue.permalink}
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-400 hover:underline"
                      >
                        Sentry
                      </a>
                      {issue.github_issue_url && (
                        <a
                          href={issue.github_issue_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sky-400 hover:underline"
                        >
                          GitHub
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
