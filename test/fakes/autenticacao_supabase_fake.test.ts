// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { AutenticacaoSupabaseFake } from "./autenticacao_supabase_fake.ts";

describe("AutenticacaoSupabaseFake", () => {
  it("simula ciclo completo de OTP, Google OAuth, escuta de sessao e logout", async () => {
    const fake = new AutenticacaoSupabaseFake();
    const eventos: Array<string | null> = [];
    const cancelar = fake.observarSessao((sessao) => {
      eventos.push(sessao?.tokenAcesso ?? null);
    });

    expect(await fake.obterSessaoAtual()).toBeNull();
    await fake.solicitarOtpEmail("dev@arestaclimb.com");
    expect(fake.emailsOtpSolicitados).toEqual(["dev@arestaclimb.com"]);

    await fake.verificarOtpEmail("dev@arestaclimb.com", "123456");
    expect((await fake.obterSessaoAtual())?.email).toBe("dev@arestaclimb.com");

    await fake.entrarComGoogle();
    expect((await fake.obterSessaoAtual())?.tokenAcesso).toBe("jwt-google-fake");

    await fake.sair();
    expect(await fake.obterSessaoAtual()).toBeNull();
    expect(eventos.length).toBeGreaterThanOrEqual(3);
    cancelar();

    fake.erroForcado = "Falha de autenticação";
    await expect(fake.obterSessaoAtual()).rejects.toThrow("Falha de autenticação");
    await expect(fake.solicitarOtpEmail("a@b.com")).rejects.toThrow(
      "Falha de autenticação",
    );
    await expect(fake.verificarOtpEmail("a@b.com", "000000")).rejects.toThrow(
      "Falha de autenticação",
    );
    await expect(fake.entrarComGoogle()).rejects.toThrow("Falha de autenticação");
  });
});
