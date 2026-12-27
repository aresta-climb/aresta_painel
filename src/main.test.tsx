// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AutenticacaoSupabaseFake } from "../test/fakes/autenticacao_supabase_fake.ts";
import { ClientePainelApiFake } from "../test/fakes/cliente_painel_api_fake.ts";
import { RelatorSentryPainelFake } from "../test/fakes/relator_sentry_fake.ts";
import {
  criarManipuladorErroRaiz,
  inicializarSeRaizPresente,
  montarAplicacaoPainel,
} from "./main.tsx";

describe("main (montarAplicacaoPainel)", () => {
  it("monta a SPA no elemento raiz, conecta hooks React 19 ao Sentry e falha explicitamente sem raiz", async () => {
    const raiz = document.createElement("div");
    document.body.appendChild(raiz);
    const auth = new AutenticacaoSupabaseFake(null);
    const api = new ClientePainelApiFake();
    const sentry = new RelatorSentryPainelFake();

    let desmontar: (() => void) | null = null;
    act(() => {
      desmontar = inicializarSeRaizPresente(raiz, {
        autenticacao: auth,
        api,
        relatorSentry: sentry,
        env: {
          VITE_SENTRY_DSN: "",
          VITE_SENTRY_ENVIRONMENT: "teste",
        },
      });
    });
    expect(desmontar).not.toBeNull();

    await waitFor(() => {
      expect(raiz.textContent).toContain("Painel de Observabilidade");
    });

    const manipular = criarManipuladorErroRaiz(sentry);
    manipular(new Error("Erro raiz"), { componentStack: "App" });
    expect(sentry.eventos).toHaveLength(1);

    act(() => {
      desmontar!();
    });

    // Também instancia clientes padrão de produção quando credenciais públicas estão presentes
    let desmontarPadrao: (() => void) | null = null;
    act(() => {
      desmontarPadrao = montarAplicacaoPainel(raiz, {
        env: {
          VITE_SUPABASE_URL: "https://teste.supabase.co",
          VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_teste",
          VITE_SENTRY_DSN: "",
        },
      });
    });
    act(() => {
      desmontarPadrao!();
    });
    raiz.remove();

    expect(inicializarSeRaizPresente(null)).toBeNull();
    expect(() => montarAplicacaoPainel(null)).toThrow(/Elemento raiz/i);
  });
});
