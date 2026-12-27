// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ClientePainelApiFake } from "../../test/fakes/cliente_painel_api_fake.ts";
import { PaginaDetalhesCroqui } from "./PaginaDetalhesCroqui.tsx";

describe("PaginaDetalhesCroqui", () => {
  it("carrega catalogo via serving para dev/admin, exibe metricas, graficos e feedbacks GitHub", async () => {
    const user = userEvent.setup();
    const api = new ClientePainelApiFake();

    render(
      <PaginaDetalhesCroqui
        token="jwt-dev"
        api={api}
        papel="dev"
        croquisPermitidos={[]}
        croquiInicial="br_mg_cipo"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Revisar proteção da 3ª chapeleta/)).toBeInTheDocument();
    });
    expect(api.chamadasDadosAbertos).toBe(1);
    expect(screen.getByText("Setor Gruta")).toBeInTheDocument();
    expect(screen.getByText("Via Clássica")).toBeInTheDocument();
    expect(screen.getByText("offline")).toBeInTheDocument();
    expect(screen.getByText("explorar")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Sessões e downloads offline por dia" })).toBeInTheDocument();

    // Seleciona outro croqui do catálogo carregado
    await user.selectOptions(screen.getByLabelText(/Selecionar croqui/i), "br_rj_urca");
    await waitFor(() => {
      expect(screen.getByText(/\[Croqui \| br_rj_urca\]/)).toBeInTheDocument();
    });

    // Alterna normalização e aplica período
    await user.click(screen.getByLabelText(/Normalizar histórico/i));
    await user.click(screen.getByRole("button", { name: /Aplicar período/i }));
    await waitFor(() => {
      expect(screen.getByText("160")).toBeInTheDocument();
    });
  });

  it("restringe autor_croqui aos croquis_permitidos sem nunca chamar /dados-abertos/*", async () => {
    const api = new ClientePainelApiFake();

    render(
      <PaginaDetalhesCroqui
        token="jwt-autor"
        api={api}
        papel="autor_croqui"
        croquisPermitidos={["br_mg_cipo"]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Serra do Cipó/)).toBeInTheDocument();
    });
    expect(api.chamadasDadosAbertos).toBe(0);
  });

  it("exibe estado vazio sem croquis vinculados e alerta de erro em falha da API", async () => {
    const apiBase = new ClientePainelApiFake();
    const { rerender, unmount } = render(
      <PaginaDetalhesCroqui
        token="jwt-autor"
        api={apiBase}
        papel="autor_croqui"
        croquisPermitidos={[]}
      />,
    );
    expect(screen.getByText(/Nenhum croqui vinculado/i)).toBeInTheDocument();

    // Fonte GA4 indisponível + troca dinâmica da prop croquiInicial
    const apiIndisponivel: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterAnalyticsCroqui: async (
          token: string,
          croquiId: string,
          params: Parameters<ClientePainelApiFake["obterAnalyticsCroqui"]>[2],
        ) => {
          const base = await apiBase.obterAnalyticsCroqui(token, croquiId, params);
          return { ...base, fonte_ga4_indisponivel: "GA4 indisponível no croqui" };
        },
      },
    );
    rerender(
      <PaginaDetalhesCroqui
        token="jwt-autor"
        api={apiIndisponivel}
        papel="autor_croqui"
        croquisPermitidos={["br_mg_cipo", "br_rj_urca"]}
        croquiInicial="br_rj_urca"
      />,
    );
    await waitFor(() => {
      expect(screen.getByText(/GA4 indisponível no croqui/)).toBeInTheDocument();
    });

    const apiFalha: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterAnalyticsCroqui: () => Promise.reject(new Error("Falha ao consultar croqui")),
        obterObjetoDadosAbertos: () => Promise.reject(new Error("Falha ao carregar catálogo")),
      },
    );
    rerender(
      <PaginaDetalhesCroqui
        token="jwt-autor"
        api={apiFalha}
        papel="autor_croqui"
        croquisPermitidos={["br_mg_cipo"]}
      />,
    );
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Falha ao consultar croqui");
    });

    unmount();
    render(
      <PaginaDetalhesCroqui
        token="jwt-dev"
        api={apiFalha}
        papel="dev"
        croquisPermitidos={[]}
      />,
    );
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Falha ao carregar catálogo");
    });
  });
});
