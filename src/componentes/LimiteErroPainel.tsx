// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * ErrorBoundary React 19 que impede telas brancas, reporta exceções ao Sentry
 * e oferece recuperação explícita ao operador.
 */

import { Component, type ErrorInfo, type ReactNode } from "react";
import {
  type InterfaceRelatorSentryPainel,
  reportarErroPainel,
} from "../servicos/telemetria_sentry.ts";

export interface PropsLimiteErroPainel {
  children: ReactNode;
  relatorSentry?: InterfaceRelatorSentryPainel;
}

interface EstadoLimiteErroPainel {
  erro: Error | null;
}

/** Limite de erro raiz da aplicação web do Painel Aresta. */
export class LimiteErroPainel extends Component<
  PropsLimiteErroPainel,
  EstadoLimiteErroPainel
> {
  public override state: EstadoLimiteErroPainel = { erro: null };

  public static getDerivedStateFromError(erro: Error): EstadoLimiteErroPainel {
    return { erro };
  }

  public override componentDidCatch(erro: Error, info: ErrorInfo): void {
    reportarErroPainel(
      erro,
      { componentStack: info.componentStack },
      this.props.relatorSentry,
    );
  }

  private readonly tentarNovamente = (): void => {
    this.setState({ erro: null });
  };

  public override render(): ReactNode {
    if (this.state.erro) {
      return (
        <main className="mx-auto my-12 max-w-xl rounded-xl border border-rose-800 bg-slate-900 p-6 text-slate-100">
          <h1 className="text-xl font-semibold text-rose-300">
            Ocorreu um erro inesperado no painel
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            A falha foi registrada automaticamente para diagnóstico no Sentry.
          </p>
          <p className="mt-3 rounded bg-slate-950 p-3 font-mono text-xs text-rose-200">
            {this.state.erro.message}
          </p>
          <button
            type="button"
            onClick={this.tentarNovamente}
            className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
          >
            Tentar novamente
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}
