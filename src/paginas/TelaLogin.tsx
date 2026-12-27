// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Tela inicial privada de autenticação via Supabase Auth (OTP por e-mail em 2 etapas
 * ou Google OAuth). Nenhuma métrica operacional é exibida antes da validação do papel.
 */

import { type FormEvent, useState } from "react";
import type { InterfaceAutenticacaoSupabase } from "../servicos/autenticacao_supabase.ts";

export interface PropsTelaLogin {
  autenticacao: InterfaceAutenticacaoSupabase;
}

/** Fluxo de autenticação OTP por e-mail e Google OAuth. */
export function TelaLogin({ autenticacao }: PropsTelaLogin) {
  const [email, setEmail] = useState("");
  const [codigoOtp, setCodigoOtp] = useState("");
  const [etapa, setEtapa] = useState<"email" | "codigo">("email");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function aoSolicitarOtp(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      await autenticacao.solicitarOtpEmail(email);
      setEtapa("codigo");
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setCarregando(false);
    }
  }

  async function aoVerificarOtp(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      await autenticacao.verificarOtpEmail(email, codigoOtp);
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setCarregando(false);
    }
  }

  async function aoEntrarGoogle(): Promise<void> {
    setErro(null);
    setCarregando(true);
    try {
      await autenticacao.entrarComGoogle();
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <header className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Aresta Climb • Acesso Privado
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Painel de Observabilidade
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Autentique-se com sua conta cadastrada para acessar o painel.
          </p>
        </header>

        {erro && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-700 bg-rose-950/60 p-3 text-sm text-rose-200"
          >
            {erro}
          </div>
        )}

        {etapa === "email" ? (
          <form onSubmit={aoSolicitarOtp} className="space-y-4">
            <div>
              <label
                htmlFor="campo-email-login"
                className="block text-sm font-medium text-slate-300"
              >
                E-mail
              </label>
              <input
                id="campo-email-login"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@arestaclimb.com"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={carregando}
              className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              Enviar código
            </button>
          </form>
        ) : (
          <form onSubmit={aoVerificarOtp} className="space-y-4">
            <p className="text-xs text-slate-400">
              Enviamos um código de verificação para{" "}
              <strong className="text-slate-200">{email}</strong>.
            </p>
            <div>
              <label
                htmlFor="campo-codigo-otp"
                className="block text-sm font-medium text-slate-300"
              >
                Código de verificação
              </label>
              <input
                id="campo-codigo-otp"
                type="text"
                inputMode="numeric"
                required
                value={codigoOtp}
                onChange={(e) => setCodigoOtp(e.target.value)}
                placeholder="000000"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={carregando}
              className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              Confirmar código
            </button>
            <button
              type="button"
              onClick={() => {
                setEtapa("email");
                setErro(null);
              }}
              className="w-full rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Trocar e-mail
            </button>
          </form>
        )}

        <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
          <div className="h-px flex-1 bg-slate-800" />
          <span>ou</span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        <button
          type="button"
          disabled={carregando}
          onClick={aoEntrarGoogle}
          className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
        >
          Entrar com Google
        </button>
      </section>
    </main>
  );
}
