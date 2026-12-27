// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ClientePainelApiFake } from "../../test/fakes/cliente_painel_api_fake.ts";
import { PaginaSaudeBackends } from "./PaginaSaudeBackends.tsx";

describe("PaginaSaudeBackends", () => {
  it("exibe disponibilidade de alvos, metricas da VM GCP, banco Supabase e valida janela maxima de 90 dias", async () => {
    const user = userEvent.setup();
    const api = new ClientePainelApiFake();

    render(<PaginaSaudeBackends token="jwt-dev" api={api} />);

    await waitFor(() => {
      expect(screen.getByText("aresta-catalogo")).toBeInTheDocument();
    });
    expect(screen.getByText("99,9%")).toBeInTheDocument();
    expect(screen.getByText("50,0 MB")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Latência dos alvos de backend" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Recursos da VM GCP" })).toBeInTheDocument();

    // Tenta consultar janela > 90 dias -> alerta explícito; depois aplica janela válida
    const campoInicio = screen.getByLabelText(/^Início$/i);
    const campoFim = screen.getByLabelText(/^Fim$/i);
    await user.clear(campoInicio);
    await user.type(campoInicio, "2026-01-01");
    await user.clear(campoFim);
    await user.type(campoFim, "2026-12-26");
    await user.click(screen.getByRole("button", { name: /Atualizar/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/90 dias/i);

    await user.clear(campoInicio);
    await user.type(campoInicio, "2026-12-21");
    await user.click(screen.getByRole("button", { name: /Atualizar/i }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  it("exibe containers degradados, falhas HTTP/cron do Supabase e erro em falha de API", async () => {
    const apiBase = new ClientePainelApiFake();
    const apiDegradado: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterSaudeBackends: async (token: string, params: Parameters<ClientePainelApiFake["obterSaudeBackends"]>[1]) => {
          const base = await apiBase.obterSaudeBackends(token, params);
          return {
            ...base,
            logs_vm_gcp: [
              {
                ...base.logs_vm_gcp[0],
                containers_degradados: [{ nome: "umami", estado: "restarting", detalhe: "OOM" }],
              },
            ],
            banco_supabase: {
              ...base.banco_supabase!,
              falhas_http: [
                {
                  id: 1,
                  status_code: 500,
                  timed_out: false,
                  error_msg: "Erro edge",
                  content: null,
                  created: "2026-12-26T00:00:00Z",
                },
              ],
              falhas_cron: [
                {
                  runid: 2,
                  jobid: 1,
                  jobname: "cron-clima",
                  status: "failed",
                  return_message: "timeout",
                  start_time: "2026-12-26T00:00:00Z",
                },
              ],
            },
          };
        },
      },
    );

    const { rerender } = render(<PaginaSaudeBackends token="jwt-dev" api={apiDegradado} />);
    await waitFor(() => {
      expect(screen.getByText(/umami \(restarting\)/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Erro edge/)).toBeInTheDocument();
    expect(screen.getByText(/cron-clima/)).toBeInTheDocument();

    const apiFalha: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterSaudeBackends: () => Promise.reject(new Error("Falha ao carregar backends")),
      },
    );
    rerender(<PaginaSaudeBackends token="jwt-dev" api={apiFalha} />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Falha ao carregar backends");
    });
  });
});
