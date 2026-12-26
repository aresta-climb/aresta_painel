// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AutenticacaoSupabaseFake } from "../test/fakes/autenticacao_supabase_fake.ts";
import { ClientePainelApiFake } from "../test/fakes/cliente_painel_api_fake.ts";
import { RelatorSentryPainelFake } from "../test/fakes/relator_sentry_fake.ts";
import { ErroHttpPainel } from "./servicos/cliente_painel_api.ts";
import { App } from "./App.tsx";

describe("App (máquina de estados Fail-Closed e abas por papel)", () => {
  it("exibe TelaLogin quando sem sessao ou erro ao ler sessao e falha fechada em erro_sessao", async () => {
    const user = userEvent.setup();
    const auth = new AutenticacaoSupabaseFake(null);
    auth.erroForcado = "Falha inicial de leitura de sessão";
    const api = new ClientePainelApiFake();
    const sentry = new RelatorSentryPainelFake();

    render(<App autenticacao={auth} api={api} relatorSentry={sentry} />);
    await waitFor(() => {
      expect(screen.getByText(/Painel de Observabilidade/i)).toBeInTheDocument();
    });
    auth.erroForcado = null;

    // Força 502 ao consultar /sessao -> estado fail-closed erro_sessao
    api.erroSessaoForcado = new ErroHttpPainel(
      502,
      "ERRO_BFF",
      "BFF temporariamente indisponível",
    );
    act(() => {
      auth.definirSessao({ tokenAcesso: "jwt-dev", email: "dev@arestaclimb.com" });
    });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "BFF temporariamente indisponível",
      );
    });
    expect(screen.queryByText(/Panorama Geral/i)).not.toBeInTheDocument();

    // Limpa falha e clica em Tentar novamente -> libera abas do papel dev (6 abas, sem Contas)
    api.erroSessaoForcado = null;
    await user.click(screen.getByRole("button", { name: /Tentar novamente/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Panorama$/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /^Contas$/i })).not.toBeInTheDocument();

    // Sai da conta e entra como usuário sem papel -> TelaAcessoRestrito
    await user.click(screen.getByRole("button", { name: /^Sair$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Painel de Observabilidade/i)).toBeInTheDocument();
    });

    act(() => {
      auth.definirSessao({ tokenAcesso: "jwt-restrito", email: "externo@exemplo.com" });
    });
    await waitFor(() => {
      expect(screen.getByText(/Acesso Restrito/i)).toBeInTheDocument();
    });

    // Sai da TelaAcessoRestrito
    await user.click(screen.getByRole("button", { name: /^Sair$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Painel de Observabilidade/i)).toBeInTheDocument();
    });
  });

  it("exibe todas as 7 abas para admin e somente Detalhes por Croqui para autor_croqui", async () => {
    const user = userEvent.setup();
    const auth = new AutenticacaoSupabaseFake({
      tokenAcesso: "jwt-admin",
      email: "admin@arestaclimb.com",
    });
    const api = new ClientePainelApiFake();

    render(<App autenticacao={auth} api={api} />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Contas$/i })).toBeInTheDocument();
    });

    // Navega pelas abas principais
    await user.click(screen.getByRole("button", { name: /^Backends$/i }));
    expect(screen.getByText("Saúde dos Backends")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Erros Sentry$/i }));
    expect(screen.getByText("Taxa de Erros (Sentry)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Clima$/i }));
    expect(screen.getByText("Observabilidade Climática")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Dados Abertos$/i }));
    expect(screen.getByText(/Explorador de Dados Abertos/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Contas$/i }));
    expect(screen.getByText("Gestão de Contas e RBAC")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Panorama$/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Serra do Cipó/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /Serra do Cipó/i }));
    await waitFor(() => {
      expect(screen.getByText("Detalhes por Croqui")).toBeInTheDocument();
    });

    // Troca para autor_croqui -> vê apenas Detalhes por Croqui
    act(() => {
      auth.definirSessao({ tokenAcesso: "jwt-autor", email: "autor@arestaclimb.com" });
    });
    await waitFor(() => {
      expect(screen.getByText("Detalhes por Croqui")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /^Panorama$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Dados Abertos$/i })).not.toBeInTheDocument();
  });
});
