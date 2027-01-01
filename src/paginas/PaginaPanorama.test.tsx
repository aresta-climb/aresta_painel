// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ClientePainelApiFake } from "../../test/fakes/cliente_painel_api_fake.ts";
import { PaginaPanorama } from "./PaginaPanorama.tsx";

describe("PaginaPanorama", () => {
  it("exibe scorecards, selo de latencia pendente, Umami, toggle 2x->1x e clique em pico", async () => {
    const user = userEvent.setup();
    const api = new ClientePainelApiFake();
    let croquiClicado = "";

    render(
      <PaginaPanorama
        token="jwt-dev"
        api={api}
        onSelecionarCroqui={(id) => {
          croquiClicado = id;
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Escaladores Ativos")).toBeInTheDocument();
    });
    expect(screen.getByText("160")).toBeInTheDocument();
    expect(screen.getByText(/Histórico normalizado \(2x → 1x\)/)).toBeInTheDocument();
    expect(screen.getByText("home_salvos_offline")).toBeInTheDocument();
    expect(screen.getByText(/Latência pendente de cadastro no GA4/i)).toBeInTheDocument();
    expect(screen.getByText("640")).toBeInTheDocument();
    expect(screen.getByText("190")).toBeInTheDocument();
    expect(screen.getByText(/aresta\.cc/i)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Sessões por dia" })).toBeInTheDocument();

    // Alterna normalização histórica (2x -> 1x) e verifica atualização imediata
    const checkboxNorm = screen.getByLabelText(/Normalizar histórico/i);
    await user.click(checkboxNorm);
    await waitFor(() => {
      expect(screen.getByText("320")).toBeInTheDocument();
    });
    expect(screen.getByText(/Histórico bruto \(sem normalização\)/)).toBeInTheDocument();

    // Clica no pico mais acessado para abrir Detalhes por Croqui
    await user.click(screen.getByRole("button", { name: /Serra do Cipó/i }));
    expect(croquiClicado).toBe("br_mg_cipo");

    // Valida limite de 730 dias e depois aplica período válido
    const campoInicio = screen.getByLabelText(/^Início$/i);
    const campoFim = screen.getByLabelText(/^Fim$/i);
    await user.clear(campoInicio);
    await user.type(campoInicio, "2020-01-01");
    await user.clear(campoFim);
    await user.type(campoFim, "2026-12-26");
    await user.click(screen.getByRole("button", { name: /Aplicar período/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/730 dias/i);

    await user.clear(campoInicio);
    await user.type(campoInicio, "2026-12-01");
    await user.click(screen.getByRole("button", { name: /Aplicar período/i }));
    await waitFor(() => {
      expect(api.chamadasPanorama.at(-1)?.inicio).toBe("2026-12-01");
    });
  });

  it("exibe avisos de indisponibilidade GA4/Umami e erro explicito em falha HTTP", async () => {
    const apiBase = new ClientePainelApiFake();
    const apiParcial: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterAnalyticsPanorama: async (token: string, params: Parameters<ClientePainelApiFake["obterAnalyticsPanorama"]>[1]) => {
          const base = await apiBase.obterAnalyticsPanorama(token, params);
          return {
            ...base,
            fonte_ga4_indisponivel: "Cota GA4 excedida",
            umami_web: null,
            umami_erro: "Umami indisponível",
            umami_aresta_cc: null,
            umami_aresta_cc_erro: "Umami aresta.cc indisponível",
            latencia_pendente_cadastro_ga4: false,
            latencia_por_tier: [{ tier_dispositivo: "medio", media_ms: 145, amostras: 40 }],
          };
        },
      },
    );

    const { rerender } = render(
      <PaginaPanorama token="jwt-dev" api={apiParcial} onSelecionarCroqui={() => {}} />,
    );
    await waitFor(() => {
      expect(screen.getByText(/Cota GA4 excedida/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Umami indisponível/)).toBeInTheDocument();
    expect(screen.getByText(/Umami aresta\.cc indisponível/)).toBeInTheDocument();
    expect(screen.getByText(/145 ms/)).toBeInTheDocument();

    const apiFalha: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterAnalyticsPanorama: () => Promise.reject(new Error("Erro 502 no panorama")),
      },
    );
    rerender(<PaginaPanorama token="jwt-dev" api={apiFalha} onSelecionarCroqui={() => {}} />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Erro 502 no panorama");
    });
  });
});
