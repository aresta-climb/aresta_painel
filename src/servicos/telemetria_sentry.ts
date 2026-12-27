// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Integração de observabilidade com o projeto Sentry `aresta-painel` via `@sentry/react`.
 *
 * Sanitiza rigorosamente cabeçalhos sensíveis (`authorization`, `cookie`, `x-api-key`) e
 * parâmetros/fragmentos de retorno OAuth (`access_token`, `refresh_token`, `code`, `token`)
 * tanto em `beforeSend` quanto em `beforeBreadcrumb`.
 */

import * as Sentry from "@sentry/react";

export interface InterfaceRelatorSentryPainel {
  capturarErro(erro: unknown, contexto?: Record<string, unknown>): void;
}

const PARAMETROS_URL_SENSIVEIS = [
  "access_token",
  "refresh_token",
  "provider_token",
  "code",
  "token",
];

/** Remove fragmentos `#...` e parâmetros OAuth sensíveis de uma URL absoluta. */
export function sanitizarUrlSensivel(urlBruta: string): string {
  try {
    const parsed = new URL(urlBruta);
    for (const chave of PARAMETROS_URL_SENSIVEIS) {
      parsed.searchParams.delete(chave);
    }
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return urlBruta;
  }
}

/** Sanitiza cabeçalhos e URL de um evento Sentry antes do envio. */
export function sanitizarEventoSentry<
  T extends { request?: { url?: string; headers?: Record<string, string> } },
>(evento: T): T {
  if (evento.request?.url) {
    evento.request.url = sanitizarUrlSensivel(evento.request.url);
  }
  if (evento.request?.headers) {
    delete evento.request.headers["authorization"];
    delete evento.request.headers["Authorization"];
    delete evento.request.headers["cookie"];
    delete evento.request.headers["Cookie"];
    delete evento.request.headers["x-api-key"];
  }
  return evento;
}

/** Sanitiza URLs registradas em breadcrumbs de navegação/HTTP (ex.: callback OAuth). */
export function sanitizarBreadcrumbSentry<
  T extends { data?: Record<string, unknown> },
>(breadcrumb: T): T {
  if (breadcrumb.data) {
    for (const campo of ["url", "from", "to"]) {
      const valor = breadcrumb.data[campo];
      if (typeof valor === "string") {
        breadcrumb.data[campo] = sanitizarUrlSensivel(valor);
      }
    }
  }
  return breadcrumb;
}

/** Inicializa `@sentry/react` quando `VITE_SENTRY_DSN` estiver configurado no build. */
export function inicializarTelemetriaSentry(opcoes: {
  dsn?: string;
  ambiente?: string;
}): boolean {
  const dsnLimpo = opcoes.dsn?.trim() ?? "";
  if (!dsnLimpo) {
    return false;
  }
  Sentry.init({
    dsn: dsnLimpo,
    environment: opcoes.ambiente?.trim() || "producao",
    beforeSend: sanitizarEventoSentry,
    beforeBreadcrumb: sanitizarBreadcrumbSentry,
  });
  return true;
}

/** Reporta uma exceção ao relator injetado (testes) ou ao SDK global `@sentry/react`. */
export function reportarErroPainel(
  erro: unknown,
  contexto?: Record<string, unknown>,
  relator?: InterfaceRelatorSentryPainel,
): void {
  if (relator) {
    relator.capturarErro(erro, contexto);
    return;
  }
  const excecao = erro instanceof Error ? erro : new Error(String(erro));
  Sentry.captureException(excecao, contexto ? { extra: contexto } : undefined);
}
