// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import {
  AutenticacaoSupabaseHttp,
  criarAutenticacaoSupabase,
  type ClienteAuthSdkMinimo,
} from "./autenticacao_supabase.ts";

describe("autenticacao_supabase", () => {
  it("delega OTP, Google OAuth, getSession, onAuthStateChange e signOut para o cliente Supabase", async () => {
    let dispararEvento: (
      evento: string,
      sessao: { access_token: string; user: { email?: string | null } } | null,
    ) => void = () => {};
    let falhar = false;
    let saiu = false;

    const sdk: ClienteAuthSdkMinimo = {
      getSession: () =>
        Promise.resolve({
          data: {
            session: falhar
              ? null
              : { access_token: "jwt-1", user: { email: "admin@arestaclimb.com" } },
          },
          error: falhar ? { message: "erro getSession" } : null,
        }),
      onAuthStateChange: (cb) => {
        dispararEvento = cb;
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                dispararEvento = () => {};
              },
            },
          },
        };
      },
      signInWithOtp: () =>
        Promise.resolve({ error: falhar ? { message: "erro otp" } : null }),
      verifyOtp: () =>
        Promise.resolve({ error: falhar ? { message: "codigo invalido" } : null }),
      signInWithOAuth: () =>
        Promise.resolve({ error: falhar ? { message: "erro google" } : null }),
      signOut: () => {
        saiu = true;
        return Promise.resolve({ error: falhar ? { message: "erro signout" } : null });
      },
    };

    const auth = new AutenticacaoSupabaseHttp(sdk);
    expect(await auth.obterSessaoAtual()).toEqual({
      tokenAcesso: "jwt-1",
      email: "admin@arestaclimb.com",
    });

    const observados: Array<string | null> = [];
    const desinscrever = auth.observarSessao((s) => observados.push(s?.tokenAcesso ?? null));
    dispararEvento("SIGNED_IN", { access_token: "jwt-2", user: { email: null } });
    dispararEvento("SIGNED_OUT", null);
    expect(observados).toEqual(["jwt-2", null]);
    desinscrever();

    await auth.solicitarOtpEmail("a@b.com");
    await auth.verificarOtpEmail("a@b.com", "123456");
    await auth.entrarComGoogle();
    await auth.sair();
    expect(saiu).toBe(true);

    falhar = true;
    await expect(auth.obterSessaoAtual()).rejects.toThrow("erro getSession");
    await expect(auth.solicitarOtpEmail("a@b.com")).rejects.toThrow("erro otp");
    await expect(auth.verificarOtpEmail("a@b.com", "000000")).rejects.toThrow(
      "codigo invalido",
    );
    await expect(auth.entrarComGoogle()).rejects.toThrow("erro google");
    await expect(auth.sair()).rejects.toThrow("erro signout");
  });

  it("falha Fail-Fast quando VITE_SUPABASE_URL ou VITE_SUPABASE_PUBLISHABLE_KEY estao ausentes", () => {
    expect(() => criarAutenticacaoSupabase({ url: "", chavePublicavel: "" })).toThrow(
      "Configuração pública do Supabase ausente",
    );
    const clienteReal = criarAutenticacaoSupabase({
      url: "https://exemplo.supabase.co",
      chavePublicavel: "sb_publishable_teste",
    });
    expect(clienteReal).toBeInstanceOf(AutenticacaoSupabaseHttp);
  });
});
