// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ClientePainelApiFake } from "../../test/fakes/cliente_painel_api_fake.ts";
import { PaginaErrosSentry } from "./PaginaErrosSentry.tsx";

describe("PaginaErrosSentry", () => {
  it("renderiza taxa de erros, issues abertas com links e aplica filtros por periodo/projeto/servico/ambiente", async () => {
    const user = userEvent.setup();
    const api = new ClientePainelApiFake();

    render(<PaginaErrosSentry token="jwt-dev" api={api} />);

    await waitFor(() => {
      expect(screen.getByText("ARESTA-BACKEND-1")).toBeInTheDocument();
    });
    expect(screen.getByRole("img", { name: "Taxa de erros Sentry" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /GitHub/i })).toHaveAttribute(
      "href",
      "https://github.com/aresta-climb/aresta_backend/issues/1",
    );

    await user.selectOptions(screen.getByLabelText(/Período/i), "24h");
    await user.selectOptions(screen.getByLabelText(/Projeto/i), "aresta-backend");
    await user.selectOptions(screen.getByLabelText(/Serviço/i), "painel-api");
    await user.selectOptions(screen.getByLabelText(/Ambiente/i), "producao");
    await user.click(screen.getByRole("button", { name: /Filtrar/i }));

    await waitFor(() => {
      expect(api.chamadasSentry.at(-1)).toEqual({
        periodo: "24h",
        projeto: "aresta-backend",
        servico: "painel-api",
        ambiente: "producao",
      });
    });
  });

  it("exibe erro explicito quando consulta ao Sentry falha", async () => {
    const apiBase = new ClientePainelApiFake();
    const apiFalha: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterErrosSentry: () => Promise.reject(new Error("Sentry fora do ar")),
      },
    );

    render(<PaginaErrosSentry token="jwt-dev" api={apiFalha} />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Sentry fora do ar");
    });
  });
});
