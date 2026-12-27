// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { RelatorSentryPainelFake } from "../../test/fakes/relator_sentry_fake.ts";
import {
  inicializarTelemetriaSentry,
  reportarErroPainel,
  sanitizarBreadcrumbSentry,
  sanitizarEventoSentry,
  sanitizarUrlSensivel,
} from "./telemetria_sentry.ts";

describe("telemetria_sentry", () => {
  it("sanitiza fragmentos/query OAuth (access_token, code, refresh_token) e cabecalhos sensiveis em beforeSend e beforeBreadcrumb", () => {
    expect(
      sanitizarUrlSensivel(
        "https://painel.arestaclimb.com/callback?code=segredo123&aba=clima#access_token=jwt_secreto&refresh_token=r1",
      ),
    ).toBe("https://painel.arestaclimb.com/callback?aba=clima");
    expect(sanitizarUrlSensivel("url-nao-absoluta")).toBe("url-nao-absoluta");

    const eventoSanitizado = sanitizarEventoSentry({
      request: {
        url: "https://painel.arestaclimb.com/?code=abc#access_token=xyz",
        headers: {
          authorization: "Bearer secreto",
          cookie: "sid=123",
          "x-api-key": "k",
          accept: "application/json",
        },
      },
    });
    expect(eventoSanitizado.request?.url).toBe("https://painel.arestaclimb.com/");
    expect(eventoSanitizado.request?.headers).toEqual({
      accept: "application/json",
    });

    const bcSanitizado = sanitizarBreadcrumbSentry({
      category: "navigation",
      data: {
        from: "https://painel.arestaclimb.com/#access_token=segredo",
        to: "https://painel.arestaclimb.com/panorama?token=xyz",
      },
    });
    expect(bcSanitizado.data?.from).toBe("https://painel.arestaclimb.com/");
    expect(bcSanitizado.data?.to).toBe("https://painel.arestaclimb.com/panorama");
  });

  it("inicializa apenas quando DSN presente e delega reporte ao relator injetado", () => {
    expect(inicializarTelemetriaSentry({ dsn: "" })).toBe(false);
    expect(
      inicializarTelemetriaSentry({
        dsn: "https://chave@o1.ingest.us.sentry.io/123",
        ambiente: "teste",
      }),
    ).toBe(true);

    const fake = new RelatorSentryPainelFake();
    reportarErroPainel(new Error("Erro critico"), { rota: "/clima" }, fake);
    reportarErroPainel("texto simples", undefined, fake);
    reportarErroPainel(new Error("Via SDK global"), { rota: "/panorama" });
    reportarErroPainel("texto via SDK global");
    expect(fake.eventos).toHaveLength(2);
    expect(fake.eventos[0].mensagem).toBe("Erro critico");
    expect(fake.eventos[1].mensagem).toBe("texto simples");
  });
});
