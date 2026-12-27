// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Ponto de entrada da SPA `aresta_painel` com React 19 (`createRoot`),
 * hooks `onUncaughtError`/`onCaughtError` conectados ao Sentry e inicialização
 * Fail-Fast das fronteiras de autenticação e API.
 */

import "./estilos.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import {
  criarAutenticacaoSupabase,
  type InterfaceAutenticacaoSupabase,
} from "./servicos/autenticacao_supabase.ts";
import {
  ClientePainelApiHttp,
  type InterfaceClientePainelApi,
} from "./servicos/cliente_painel_api.ts";
import {
  inicializarTelemetriaSentry,
  type InterfaceRelatorSentryPainel,
  reportarErroPainel,
} from "./servicos/telemetria_sentry.ts";

export interface OpcoesMontagemPainel {
  autenticacao?: InterfaceAutenticacaoSupabase;
  api?: InterfaceClientePainelApi;
  relatorSentry?: InterfaceRelatorSentryPainel;
  env?: Record<string, string | undefined>;
}

/** Cria o callback de erro raiz do React 19 conectado ao Sentry. */
export function criarManipuladorErroRaiz(
  relatorSentry?: InterfaceRelatorSentryPainel,
): (erro: unknown, info: { componentStack?: string }) => void {
  return (erro, info) => {
    reportarErroPainel(
      erro,
      { componentStack: info.componentStack },
      relatorSentry,
    );
  };
}

/** Monta a SPA no elemento raiz informado, devolvendo função de desmontagem limpa. */
export function montarAplicacaoPainel(
  elementoRaiz: HTMLElement | null,
  opcoes: OpcoesMontagemPainel = {},
): () => void {
  if (!elementoRaiz) {
    throw new Error("Elemento raiz '#root' ausente no documento HTML.");
  }

  const env = opcoes.env ?? (import.meta.env as Record<string, string | undefined>);
  inicializarTelemetriaSentry({
    dsn: env.VITE_SENTRY_DSN,
    ambiente: env.VITE_SENTRY_ENVIRONMENT,
  });

  const autenticacao =
    opcoes.autenticacao ??
    criarAutenticacaoSupabase({
      url: env.VITE_SUPABASE_URL,
      chavePublicavel: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    });

  const api =
    opcoes.api ??
    new ClientePainelApiHttp({ relatorSentry: opcoes.relatorSentry });

  const manipularErro = criarManipuladorErroRaiz(opcoes.relatorSentry);

  const raiz = createRoot(elementoRaiz, {
    onUncaughtError: manipularErro,
    onCaughtError: manipularErro,
  });

  raiz.render(
    <StrictMode>
      <App
        autenticacao={autenticacao}
        api={api}
        relatorSentry={opcoes.relatorSentry}
      />
    </StrictMode>,
  );

  return () => {
    raiz.unmount();
  };
}

/** Inicializa automaticamente no navegador quando `#root` existir no DOM. */
export function inicializarSeRaizPresente(
  elementoRaiz: HTMLElement | null = document.getElementById("root"),
  opcoes?: OpcoesMontagemPainel,
): (() => void) | null {
  if (!elementoRaiz) {
    return null;
  }
  return montarAplicacaoPainel(elementoRaiz, opcoes);
}

inicializarSeRaizPresente();
