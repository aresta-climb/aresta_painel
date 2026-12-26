// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Fake determinístico `test-only` para `InterfaceAutenticacaoSupabase`.
 */

import type {
  InterfaceAutenticacaoSupabase,
  SessaoAuthPainel,
} from "../../src/servicos/autenticacao_supabase.ts";

export class AutenticacaoSupabaseFake implements InterfaceAutenticacaoSupabase {
  private sessaoAtual: SessaoAuthPainel | null;
  private readonly observadores = new Set<
    (sessao: SessaoAuthPainel | null) => void
  >();
  public emailsOtpSolicitados: string[] = [];
  public erroForcado: string | null = null;
  public tokenPadraoOtp = "jwt-otp-fake";
  public tokenPadraoGoogle = "jwt-google-fake";
  public emailPadraoGoogle = "google@arestaclimb.com";

  constructor(sessaoInicial: SessaoAuthPainel | null = null) {
    this.sessaoAtual = sessaoInicial;
  }

  public definirSessao(sessao: SessaoAuthPainel | null): void {
    this.sessaoAtual = sessao;
    for (const cb of this.observadores) {
      cb(sessao);
    }
  }

  public obterSessaoAtual(): Promise<SessaoAuthPainel | null> {
    if (this.erroForcado) return Promise.reject(new Error(this.erroForcado));
    return Promise.resolve(this.sessaoAtual);
  }

  public observarSessao(
    callback: (sessao: SessaoAuthPainel | null) => void,
  ): () => void {
    this.observadores.add(callback);
    return () => {
      this.observadores.delete(callback);
    };
  }

  public solicitarOtpEmail(email: string): Promise<void> {
    if (this.erroForcado) return Promise.reject(new Error(this.erroForcado));
    this.emailsOtpSolicitados.push(email.trim());
    return Promise.resolve();
  }

  public verificarOtpEmail(email: string, _codigo: string): Promise<void> {
    if (this.erroForcado) return Promise.reject(new Error(this.erroForcado));
    this.definirSessao({
      tokenAcesso: this.tokenPadraoOtp,
      email: email.trim(),
    });
    return Promise.resolve();
  }

  public entrarComGoogle(): Promise<void> {
    if (this.erroForcado) return Promise.reject(new Error(this.erroForcado));
    this.definirSessao({
      tokenAcesso: this.tokenPadraoGoogle,
      email: this.emailPadraoGoogle,
    });
    return Promise.resolve();
  }

  public sair(): Promise<void> {
    this.definirSessao(null);
    return Promise.resolve();
  }
}
