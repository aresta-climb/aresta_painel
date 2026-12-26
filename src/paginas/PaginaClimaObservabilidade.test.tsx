// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ClientePainelApiFake } from "../../test/fakes/cliente_painel_api_fake.ts";
import { RelatorSentryPainelFake } from "../../test/fakes/relator_sentry_fake.ts";
import { PaginaClimaObservabilidade } from "./PaginaClimaObservabilidade.tsx";

describe("PaginaClimaObservabilidade", () => {
  it("exibe saude das 13 fontes, cota BigQuery, UFs CEMADEN e explora epochs atual (JSON) e hot/cold (gzip) com celula_id e escopo_primario", async () => {
    const user = userEvent.setup();
    const api = new ClientePainelApiFake();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => "blob:clima";
    URL.revokeObjectURL = () => {};

    try {
      render(<PaginaClimaObservabilidade token="jwt-dev" api={api} />);

      // Sub-aba 1: Saúde das 13 fontes
      await waitFor(() => {
        expect(screen.getByText("weathernext_3")).toBeInTheDocument();
      });
      expect(screen.getByText(/UFs com falha no CEMADEN: MG/)).toBeInTheDocument();
      expect(screen.getByText(/200,00 GB \/ 1,00 TiB/)).toBeInTheDocument();
      expect(screen.getByRole("img", { name: "Uptime das 13 fontes climáticas" })).toBeInTheDocument();

      // Aplica filtro de período válido na sub-aba Saúde
      await user.click(screen.getByRole("button", { name: /Atualizar/i }));

      // Alterna para Sub-aba 2: Explorador de Epochs
      await user.click(screen.getByRole("tab", { name: /Explorador de Epochs/i }));
      await waitFor(() => {
        expect(screen.getByLabelText(/Ponto monitorado/i)).toBeInTheDocument();
      });

      // Seleciona ponto de calibração e aplica período válido
      await user.selectOptions(screen.getByLabelText(/Ponto monitorado/i), "est_cipo_1");
      await user.click(screen.getByRole("button", { name: /Carregar epochs/i }));

      // Abre epoch da camada 'atual' (JSON direto + gráfico ECharts da camada atual)
      await user.click(screen.getByRole("button", { name: /Abrir atual \(2026-12-26\)/i }));
      await waitFor(() => {
        expect(screen.getByText(/"origem": "r2_dinamico"/)).toBeInTheDocument();
      });
      expect(screen.getByRole("img", { name: "Sobreposição de modelos climáticos" })).toBeInTheDocument();

      // Testa pico público (sem estacao_cemaden_id): usa radar_por_pico e nunca índice 0 do CEMADEN
      await user.selectOptions(screen.getByLabelText(/Ponto monitorado/i), "br_mg_cipo");
      await user.click(screen.getByRole("button", { name: /Sobrepor dia 2026-12-25/i }));
      await waitFor(() => {
        expect(screen.getByText("Sobreposição HOT (2026-12-25)")).toBeInTheDocument();
      });

      // Volta para ponto de calibração e sobrepõe dia 'hot' (CEMADEN + Radar Calibração + PARDIG + WeatherNext P10/P50/P90)
      await user.selectOptions(screen.getByLabelText(/Ponto monitorado/i), "est_cipo_1");
      const chamadasAntes = api.chamadasEpochCompactado.length;
      await user.click(screen.getByRole("button", { name: /Sobrepor dia 2026-12-25/i }));
      await waitFor(() => {
        expect(api.chamadasEpochCompactado.length).toBe(chamadasAntes + 6);
      });
      expect(api.chamadasEpochCompactado).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            camada: "hot",
            fonte_id: "open_meteo_ecmwf_ifs",
            celula_id: "c_193_436",
            escopo_primario: "publico",
          }),
          expect.objectContaining({
            camada: "hot",
            fonte_id: "weathernext_3",
            celula_id: "wn_193_436",
            escopo_primario: "calibracao",
          }),
        ]),
      );

      // Abre epoch da camada 'cold' (Google Drive gzip)
      await user.click(screen.getByRole("button", { name: /Sobrepor dia 2026-12-01/i }));
      await waitFor(() => {
        expect(screen.getByText("Sobreposição COLD (2026-12-01)")).toBeInTheDocument();
      });
      expect(api.chamadasEpochCompactado.at(-1)).toMatchObject({
        camada: "cold",
        data: "2026-12-01",
        pacote: "calibracao",
        celula_id: "wn_193_436",
        escopo_primario: "calibracao",
      });

      // Baixa e copia JSON bruto
      let copiado = "";
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (texto: string) => {
            copiado = texto;
          },
        },
      });
      await user.click(screen.getByRole("button", { name: /Copiar JSON/i }));
      expect(copiado).toContain("weathernext_3");
      await user.click(screen.getByRole("button", { name: /Baixar JSON/i }));

      // Volta para a sub-aba Saúde
      await user.click(screen.getByRole("tab", { name: /Saúde das 13 Fontes/i }));
      expect(screen.getByText("weathernext_3")).toBeInTheDocument();
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it("exibe erro explicito quando falham consultas de saude, listagem ou abertura de epoch", async () => {
    const user = userEvent.setup();
    const apiBase = new ClientePainelApiFake();
    const apiFalha: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterSaudeClima: () => Promise.reject(new Error("Falha saúde clima")),
        listarEpochsClima: () => Promise.reject(new Error("Falha listar epochs")),
      },
    );

    render(<PaginaClimaObservabilidade token="jwt-dev" api={apiFalha} />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Falha saúde clima");
    });

    await user.click(screen.getByRole("tab", { name: /Explorador de Epochs/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Falha listar epochs");
    });

    // Erro local de descompressão gzip em HTTP 200 -> exibe alerta e reporta ao Sentry
    const sentry = new RelatorSentryPainelFake();
    const apiGzipCorrompido: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        obterEpochCompactadoClima: () => Promise.resolve(new Uint8Array([1, 2, 3])),
      },
    );
    render(
      <PaginaClimaObservabilidade
        token="jwt-dev"
        api={apiGzipCorrompido}
        relatorSentry={sentry}
      />,
    );
    const abasEpochs = screen.getAllByRole("tab", { name: /Explorador de Epochs/i });
    await user.click(abasEpochs[abasEpochs.length - 1]);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Sobrepor dia 2026-12-25/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /Sobrepor dia 2026-12-25/i }));
    await waitFor(() => {
      expect(sentry.eventos).toHaveLength(1);
    });
  });
});
