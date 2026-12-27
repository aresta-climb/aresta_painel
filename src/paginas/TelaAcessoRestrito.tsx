// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Tela Fail-Closed exibida quando o usuário está autenticado no Supabase Auth,
 * porém não possui papel ativo cadastrado em `painel_contas`.
 */

export interface PropsTelaAcessoRestrito {
  email: string | null;
  onSair: () => void | Promise<void>;
}

/** Informa explicitamente ausência de permissão e oferece saída segura. */
export function TelaAcessoRestrito({ email, onSair }: PropsTelaAcessoRestrito) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-amber-700/70 bg-slate-900 p-6 shadow-xl">
        <h1 className="text-xl font-bold text-amber-300">Acesso Restrito</h1>
        <p className="mt-2 text-sm text-slate-300">
          A conta <strong className="text-white">{email ?? "autenticada"}</strong>{" "}
          não possui papel ativo no Painel Aresta. Solicite a liberação de acesso
          a um administrador.
        </p>
        <button
          type="button"
          onClick={() => void onSair()}
          className="mt-5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          Sair
        </button>
      </section>
    </main>
  );
}
