// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { RelatorSentryPainelFake } from "./relator_sentry_fake.ts";

describe("RelatorSentryPainelFake", () => {
  it("registra erros capturados com tags e extras e permite limpar estado", () => {
    const fake = new RelatorSentryPainelFake();
    fake.capturarErro(new Error("Falha de rede"), { modulo: "clima" });
    expect(fake.eventos).toHaveLength(1);
    expect(fake.eventos[0].mensagem).toBe("Falha de rede");
    expect(fake.eventos[0].contexto?.modulo).toBe("clima");

    fake.limpar();
    expect(fake.eventos).toHaveLength(0);
  });
});
