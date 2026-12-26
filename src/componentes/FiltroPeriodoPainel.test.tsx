// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { FiltroPeriodoPainel } from "./FiltroPeriodoPainel.tsx";

describe("FiltroPeriodoPainel", () => {
  it("valida limite de dias, alterna normalizacao e aplica intervalo valido", async () => {
    const user = userEvent.setup();
    let aplicado: { inicio: string; fim: string } | null = null;
    let normalizado = true;

    render(
      <FiltroPeriodoPainel
        inicio="2026-12-20"
        fim="2026-12-26"
        maxDias={90}
        mostrarNormalizacao={true}
        normalizarHistorico={normalizado}
        onAlternarNormalizacao={(v) => {
          normalizado = v;
        }}
        onAplicar={(inicio, fim) => {
          aplicado = { inicio, fim };
        }}
      />,
    );

    await user.click(screen.getByLabelText(/Normalizar histórico/i));
    expect(normalizado).toBe(false);

    const campoInicio = screen.getByLabelText(/^Início$/i);
    await user.clear(campoInicio);
    await user.type(campoInicio, "2026-01-01");
    await user.click(screen.getByRole("button", { name: /Aplicar período/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/90 dias/i);
    expect(aplicado).toBeNull();

    await user.clear(campoInicio);
    await user.type(campoInicio, "2026-12-10");
    await user.click(screen.getByRole("button", { name: /Aplicar período/i }));
    expect(aplicado).toEqual({ inicio: "2026-12-10", fim: "2026-12-26" });
  });
});
