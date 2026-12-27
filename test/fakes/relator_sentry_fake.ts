// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Fake determinístico `test-only` para captura de erros de telemetria Sentry na SPA.
 */

import type { InterfaceRelatorSentryPainel } from "../../src/servicos/telemetria_sentry.ts";

export interface EventoCapturadoSentryFake {
  mensagem: string;
  contexto?: Record<string, unknown>;
}

export class RelatorSentryPainelFake implements InterfaceRelatorSentryPainel {
  public eventos: EventoCapturadoSentryFake[] = [];

  public capturarErro(erro: unknown, contexto?: Record<string, unknown>): void {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    this.eventos.push({ mensagem, contexto });
  }

  public limpar(): void {
    this.eventos = [];
  }
}
