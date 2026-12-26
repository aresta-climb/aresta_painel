// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import {
  ROTA_INGERIR_METRICAS_VM_GCP,
  ROTA_OBTER_ROBOTS_TXT_PAINEL,
  ROTA_OBTER_SAUDE_PAINEL_API,
  ROTA_OBTER_SESSAO_PAINEL,
} from "../aresta_api/openapi/generated/ts/painel.ts";
import entrada, {
  type AmbienteEdgePainel,
  CSP_PAINEL_ARESTA,
  processarRequisicaoEdgePainel,
} from "./entrada.ts";

describe("worker/entrada — Edge Worker Static Assets + Service Binding PAINEL_API", () => {
  it("serve /robots.txt com Disallow: / em GET e HEAD e rejeita POST com 405", async () => {
    const resGet = await processarRequisicaoEdgePainel(
      new Request(`https://painel.arestaclimb.com${ROTA_OBTER_ROBOTS_TXT_PAINEL}`),
      {},
    );
    expect(resGet.status).toBe(200);
    expect(await resGet.text()).toBe("User-agent: *\nDisallow: /\n");
    expect(resGet.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");

    const resHead = await processarRequisicaoEdgePainel(
      new Request(`https://painel.arestaclimb.com${ROTA_OBTER_ROBOTS_TXT_PAINEL}`, {
        method: "HEAD",
      }),
      {},
    );
    expect(resHead.status).toBe(200);

    const resPost = await processarRequisicaoEdgePainel(
      new Request(`https://painel.arestaclimb.com${ROTA_OBTER_ROBOTS_TXT_PAINEL}`, {
        method: "POST",
      }),
      {},
    );
    expect(resPost.status).toBe(405);
  });

  it("encaminha /health e /api/v1/painel/* via Service Binding PAINEL_API preservando metodo, headers e body", async () => {
    const recebidas: Array<{
      url: string;
      method: string;
      auth: string | null;
      body: string;
    }> = [];

    const env: AmbienteEdgePainel = {
      PAINEL_API: {
        fetch: async (req: Request) => {
          recebidas.push({
            url: req.url,
            method: req.method,
            auth: req.headers.get("Authorization"),
            body: req.method === "POST" ? await req.text() : "",
          });
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        },
      },
    };

    const rHealth = await entrada.fetch(
      new Request(`https://painel.arestaclimb.com${ROTA_OBTER_SAUDE_PAINEL_API}`),
      env,
    );
    expect(rHealth.status).toBe(200);

    const rSessao = await entrada.fetch(
      new Request(`https://painel.arestaclimb.com${ROTA_OBTER_SESSAO_PAINEL}`, {
        headers: { Authorization: "Bearer jwt-abc" },
      }),
      env,
    );
    expect(rSessao.status).toBe(200);

    const rPost = await entrada.fetch(
      new Request(`https://painel.arestaclimb.com${ROTA_INGERIR_METRICAS_VM_GCP}`, {
        method: "POST",
        headers: {
          Authorization: "Bearer tok-vm",
          "Content-Type": "application/json",
        },
        body: '{"ram_pct":40}',
      }),
      env,
    );
    expect(rPost.status).toBe(200);
    expect(recebidas).toHaveLength(3);
    expect(recebidas[2]).toEqual({
      url: `https://painel.arestaclimb.com${ROTA_INGERIR_METRICAS_VM_GCP}`,
      method: "POST",
      auth: "Bearer tok-vm",
      body: '{"ram_pct":40}',
    });
  });

  it("falha Fail-Fast 500 se binding PAINEL_API ou ASSETS estiver ausente", async () => {
    const rSemApi = await processarRequisicaoEdgePainel(
      new Request(`https://painel.arestaclimb.com${ROTA_OBTER_SESSAO_PAINEL}`),
      {},
    );
    expect(rSemApi.status).toBe(500);

    const rSemAssets = await processarRequisicaoEdgePainel(
      new Request("https://painel.arestaclimb.com/clima"),
      {},
    );
    expect(rSemAssets.status).toBe(500);
  });

  it("serve assets via ASSETS anexando CSP, X-Robots-Tag e Cache-Control no-store em HTML", async () => {
    const env: AmbienteEdgePainel = {
      ASSETS: {
        fetch: (req: Request) => {
          const url = new URL(req.url);
          if (url.pathname.endsWith(".js")) {
            return Promise.resolve(
              new Response("console.log(1);", {
                status: 200,
                headers: {
                  "Content-Type": "application/javascript; charset=utf-8",
                  "Cache-Control": "public, max-age=31536000, immutable",
                },
              }),
            );
          }
          return Promise.resolve(
            new Response("<!doctype html><html></html>", {
              status: 200,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }),
          );
        },
      },
    };

    const rHtml = await processarRequisicaoEdgePainel(
      new Request("https://painel.arestaclimb.com/clima"),
      env,
    );
    expect(rHtml.status).toBe(200);
    expect(rHtml.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
    expect(rHtml.headers.get("Content-Security-Policy")).toBe(CSP_PAINEL_ARESTA);
    expect(rHtml.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(rHtml.headers.get("Referrer-Policy")).toBe("same-origin");
    expect(rHtml.headers.get("Cache-Control")).toBe("no-store");

    const rJs = await processarRequisicaoEdgePainel(
      new Request("https://painel.arestaclimb.com/assets/app-123.js"),
      env,
    );
    expect(rJs.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(rJs.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
  });
});
