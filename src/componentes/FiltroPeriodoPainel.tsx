// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Barra reutilizável de seleção de período UTC com validação explícita de limite
 * de dias alinhado ao BFF e opção opcional de normalização histórica (2x -> 1x).
 */

import { type FormEvent, useId, useState } from "react";
import { validarJanelaDatasUtc } from "./formatadores.ts";

export interface PropsFiltroPeriodoPainel {
  inicio: string;
  fim: string;
  maxDias: number;
  textoBotao?: string;
  mostrarNormalizacao?: boolean;
  normalizarHistorico?: boolean;
  onAlternarNormalizacao?: (valor: boolean) => void;
  onAplicar: (inicio: string, fim: string) => void;
}

/** Filtro de intervalo UTC com validação Fail-Fast do limite máximo de dias. */
export function FiltroPeriodoPainel({
  inicio,
  fim,
  maxDias,
  textoBotao = "Aplicar período",
  mostrarNormalizacao = false,
  normalizarHistorico = true,
  onAlternarNormalizacao,
  onAplicar,
}: PropsFiltroPeriodoPainel) {
  const idBase = useId();
  const [inicioLocal, setInicioLocal] = useState(inicio);
  const [fimLocal, setFimLocal] = useState(fim);
  const [erroJanela, setErroJanela] = useState<string | null>(null);

  function aoSubmeter(evento: FormEvent): void {
    evento.preventDefault();
    const erro = validarJanelaDatasUtc(inicioLocal, fimLocal, maxDias);
    if (erro) {
      setErroJanela(erro);
      return;
    }
    setErroJanela(null);
    onAplicar(inicioLocal, fimLocal);
  }

  return (
    <form
      onSubmit={aoSubmeter}
      className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4"
    >
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label
            htmlFor={`${idBase}-inicio`}
            className="block text-xs font-medium text-slate-300"
          >
            Início
          </label>
          <input
            id={`${idBase}-inicio`}
            type="date"
            value={inicioLocal}
            onChange={(e) => setInicioLocal(e.target.value)}
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
          />
        </div>

        <div>
          <label
            htmlFor={`${idBase}-fim`}
            className="block text-xs font-medium text-slate-300"
          >
            Fim
          </label>
          <input
            id={`${idBase}-fim`}
            type="date"
            value={fimLocal}
            onChange={(e) => setFimLocal(e.target.value)}
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-500"
        >
          {textoBotao}
        </button>

        {mostrarNormalizacao && onAlternarNormalizacao && (
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={normalizarHistorico}
              onChange={(e) => onAlternarNormalizacao(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500"
            />
            <span>Normalizar histórico 2x → 1x (v0.6–v0.7.3)</span>
          </label>
        )}
      </div>

      {erroJanela && (
        <div
          role="alert"
          className="rounded-lg border border-amber-700 bg-amber-950/50 px-3 py-2 text-xs text-amber-200"
        >
          {erroJanela}
        </div>
      )}
    </form>
  );
}
