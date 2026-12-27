// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Fronteira de autenticação Supabase Auth (OTP por e-mail e Google OAuth) para a SPA.
 */

import { createClient } from "@supabase/supabase-js";

export interface SessaoAuthPainel {
  tokenAcesso: string;
  email: string | null;
}

export interface InterfaceAutenticacaoSupabase {
  obterSessaoAtual(): Promise<SessaoAuthPainel | null>;
  observarSessao(callback: (sessao: SessaoAuthPainel | null) => void): () => void;
  solicitarOtpEmail(email: string): Promise<void>;
  verificarOtpEmail(email: string, codigo: string): Promise<void>;
  entrarComGoogle(): Promise<void>;
  sair(): Promise<void>;
}

interface SessaoSdkMinima {
  access_token: string;
  user: { email?: string | null };
}

export interface ClienteAuthSdkMinimo {
  getSession(): Promise<{
    data: { session: SessaoSdkMinima | null };
    error: { message: string } | null;
  }>;
  onAuthStateChange(
    callback: (evento: string, sessao: SessaoSdkMinima | null) => void,
  ): { data: { subscription: { unsubscribe: () => void } } };
  signInWithOtp(entrada: {
    email: string;
    options?: { shouldCreateUser?: boolean };
  }): Promise<{ error: { message: string } | null }>;
  verifyOtp(entrada: {
    email: string;
    token: string;
    type: "email";
  }): Promise<{ error: { message: string } | null }>;
  signInWithOAuth(entrada: {
    provider: "google";
    options?: { redirectTo?: string };
  }): Promise<{ error: { message: string } | null }>;
  signOut(): Promise<{ error: { message: string } | null }>;
}

function mapearSessaoSdk(sessao: SessaoSdkMinima | null): SessaoAuthPainel | null {
  if (!sessao) return null;
  return {
    tokenAcesso: sessao.access_token,
    email: sessao.user.email ?? null,
  };
}

/** Implementação de produção sobre o cliente oficial `@supabase/supabase-js`. */
export class AutenticacaoSupabaseHttp implements InterfaceAutenticacaoSupabase {
  private readonly auth: ClienteAuthSdkMinimo;

  constructor(auth: ClienteAuthSdkMinimo) {
    this.auth = auth;
  }

  public async obterSessaoAtual(): Promise<SessaoAuthPainel | null> {
    const { data, error } = await this.auth.getSession();
    if (error) {
      throw new Error(error.message);
    }
    return mapearSessaoSdk(data.session);
  }

  public observarSessao(
    callback: (sessao: SessaoAuthPainel | null) => void,
  ): () => void {
    const { data } = this.auth.onAuthStateChange((_evento, sessao) => {
      callback(mapearSessaoSdk(sessao));
    });
    return () => data.subscription.unsubscribe();
  }

  public async solicitarOtpEmail(email: string): Promise<void> {
    const { error } = await this.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false },
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  public async verificarOtpEmail(email: string, codigo: string): Promise<void> {
    const { error } = await this.auth.verifyOtp({
      email: email.trim(),
      token: codigo.trim(),
      type: "email",
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  public async entrarComGoogle(): Promise<void> {
    const { error } = await this.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: globalThis.location.origin },
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  public async sair(): Promise<void> {
    const { error } = await this.auth.signOut();
    if (error) {
      throw new Error(error.message);
    }
  }
}

/** Instancia o cliente Supabase Auth exigindo variáveis públicas em modo Fail-Fast. */
export function criarAutenticacaoSupabase(config: {
  url?: string;
  chavePublicavel?: string;
}): AutenticacaoSupabaseHttp {
  const url = config.url?.trim() ?? "";
  const chave = config.chavePublicavel?.trim() ?? "";
  if (!url || !chave) {
    throw new Error(
      "Configuração pública do Supabase ausente (VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY).",
    );
  }
  const cliente = createClient(url, chave, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return new AutenticacaoSupabaseHttp(cliente.auth as unknown as ClienteAuthSdkMinimo);
}
