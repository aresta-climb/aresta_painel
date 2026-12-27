// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { RelatorSentryPainelFake } from "../../test/fakes/relator_sentry_fake.ts";
import { ClientePainelApiHttp, ErroHttpPainel } from "./cliente_painel_api.ts";

describe("cliente_painel_api", () => {
  it("chama rotas canonicas de aresta_api discriminando JSON em camada=atual vs Uint8Array em hot/cold e objetos", async () => {
    const chamadas: Array<{ url: string; method: string; auth: string | null }> = [];
    const relator = new RelatorSentryPainelFake();

    const fetchMock: typeof fetch = (entrada, init) => {
      const url = String(entrada);
      const headers = new Headers(init?.headers);
      chamadas.push({
        url,
        method: init?.method ?? "GET",
        auth: headers.get("Authorization"),
      });

      if (url.includes("/clima/epochs/conteudo") && url.includes("camada=hot")) {
        return Promise.resolve(
          new Response(new Uint8Array([31, 139, 8, 0]), {
            status: 200,
            headers: { "Content-Type": "application/gzip" },
          }),
        );
      }
      if (url.includes("/dados-abertos/objeto")) {
        return Promise.resolve(
          new Response(new Uint8Array([10, 20, 30]), {
            status: 200,
            headers: { "Content-Type": "application/octet-stream" },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ ok: true, origem: "r2_dinamico" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    };

    const api = new ClientePainelApiHttp({ fetchFn: fetchMock, relatorSentry: relator });
    await api.obterSessao("jwt-1");
    await api.listarContas("jwt-1");
    await api.salvarConta("jwt-1", {
      email: "a@b.com",
      papel: "dev",
      croquis_permitidos: [],
    });
    await api.revogarConta("jwt-1", "uuid-1");
    await api.obterSaudeBackends("jwt-1", { inicio: "2026-12-20", fim: "2026-12-26" });
    await api.obterErrosSentry("jwt-1", {
      periodo: "7d",
      projeto: "aresta-backend",
      servico: "painel-api",
      ambiente: "producao",
    });
    await api.obterAnalyticsPanorama("jwt-1", {
      inicio: "2026-12-01",
      fim: "2026-12-26",
      normalizar_historico: false,
    });
    await api.obterAnalyticsCroqui("jwt-1", "br_mg_cipo", {
      normalizar_historico: true,
    });
    await api.listarFeedbacksCroqui("jwt-1", "br_mg_cipo");
    await api.obterSaudeClima("jwt-1", { inicio: "2026-12-20", fim: "2026-12-26" });
    await api.listarEpochsClima("jwt-1", { inicio: "2026-12-01", fim: "2026-12-26" });

    const atual = await api.obterEpochAtualClima("jwt-1", { ponto_id: "br_mg_cipo" });
    expect(atual.origem).toBe("r2_dinamico");

    const gz = await api.obterEpochCompactadoClima("jwt-1", {
      camada: "hot",
      chave: "v2/previsoes/x.json.gz",
      celula_id: "c1",
      escopo_primario: "calibracao",
    });
    expect(gz).toEqual(new Uint8Array([31, 139, 8, 0]));

    await api.listarDadosAbertos("jwt-1", {
      bucket: "serving",
      prefixo: "v4/",
      cursor: "abc",
    });
    const obj = await api.obterObjetoDadosAbertos("jwt-1", {
      bucket: "serving",
      chave: "v4/indice.binarypb",
    });
    expect(obj).toEqual(new Uint8Array([10, 20, 30]));

    expect(chamadas.every((c) => c.auth === "Bearer jwt-1")).toBe(true);
    expect(relator.eventos).toHaveLength(0);
  });

  it("traduz ErroApiPainel (409) sem spam no Sentry e reporta erros 502/rede ao Sentry", async () => {
    const relator = new RelatorSentryPainelFake();
    let modo: "409" | "502" | "rede" | "texto500" = "409";

    const api = new ClientePainelApiHttp({
      relatorSentry: relator,
      fetchFn: () => {
        if (modo === "rede") {
          return Promise.reject(new Error("Falha de rede"));
        }
        if (modo === "409") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                codigo: "ULTIMO_ADMIN_ATIVO",
                erro: "Não é permitido remover o último admin.",
              }),
              { status: 409, headers: { "Content-Type": "application/json" } },
            ),
          );
        }
        if (modo === "texto500") {
          return Promise.resolve(new Response("erro bruto", { status: 500 }));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ codigo: "ERRO_INTEGRACAO_PAINEL", erro: "Upstream 502" }),
            { status: 502, headers: { "Content-Type": "application/json" } },
          ),
        );
      },
    });

    await expect(api.revogarConta("jwt-1", "uuid-1")).rejects.toBeInstanceOf(
      ErroHttpPainel,
    );
    expect(relator.eventos).toHaveLength(0);

    modo = "502";
    await expect(api.obterSessao("jwt-1")).rejects.toMatchObject({ status: 502 });
    expect(relator.eventos).toHaveLength(1);

    modo = "texto500";
    await expect(
      api.obterObjetoDadosAbertos("jwt-1", { bucket: "serving", chave: "a" }),
    ).rejects.toMatchObject({ status: 500 });
    expect(relator.eventos).toHaveLength(2);

    modo = "rede";
    await expect(api.obterSessao("jwt-1")).rejects.toThrow("Falha de rede");
    expect(relator.eventos).toHaveLength(3);
  });
});
