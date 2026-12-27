// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Jornada ponta a ponta da SPA `aresta_painel` exercitando os 5 fluxos completos
 * do `design.md` contra os Fakes determinísticos de `test/fakes/`.
 */

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../src/App.tsx";
import { ErroHttpPainel } from "../src/servicos/cliente_painel_api.ts";
import { AutenticacaoSupabaseFake } from "./fakes/autenticacao_supabase_fake.ts";
import { ClientePainelApiFake } from "./fakes/cliente_painel_api_fake.ts";
import { RelatorSentryPainelFake } from "./fakes/relator_sentry_fake.ts";

describe("Jornada E2E do Painel Aresta (PEA-0044)", () => {
  it("percorre erro 502 fail-closed, login OTP restrito, autor_croqui isolado, dev completo e admin RBAC 409", async () => {
    const user = userEvent.setup();
    const auth = new AutenticacaoSupabaseFake(null);
    const api = new ClientePainelApiFake();
    const sentry = new RelatorSentryPainelFake();

    render(<App autenticacao={auth} api={api} relatorSentry={sentry} />);

    // 1. Login OTP como conta sem papel -> Acesso Restrito (Fail-Closed)
    await waitFor(() => {
      expect(screen.getByLabelText(/E-mail/i)).toBeInTheDocument();
    });
    await user.type(screen.getByLabelText(/E-mail/i), "externo@exemplo.com");
    await user.click(screen.getByRole("button", { name: /Enviar código/i }));
    await user.type(screen.getByLabelText(/Código de verificação/i), "123456");
    await user.click(screen.getByRole("button", { name: /Confirmar código/i }));
    await waitFor(() => {
      expect(screen.getByText(/Acesso Restrito/i)).toBeInTheDocument();
    });

    // 2. Erro 502 em /sessao -> estado fail-closed erro_sessao
    api.erroSessaoForcado = new ErroHttpPainel(502, "BFF_OFFLINE", "Gateway 502");
    act(() => {
      auth.definirSessao({ tokenAcesso: "jwt-autor", email: "autor@arestaclimb.com" });
    });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Gateway 502");
    });

    // 3. Recupera como autor_croqui -> vê só croquis_permitidos + feedbacks sem tocar /dados-abertos/*
    api.erroSessaoForcado = null;
    await user.click(screen.getByRole("button", { name: /Tentar novamente/i }));
    await waitFor(() => {
      expect(screen.getByText(/Revisar proteção da 3ª chapeleta/)).toBeInTheDocument();
    });
    expect(api.chamadasDadosAbertos).toBe(0);

    // 4. Promove sessão para dev -> Panorama (toggle 2x->1x), Clima (atual + hot gzip) e Dados Abertos (.binarypb + LICENCA.txt)
    act(() => {
      auth.definirSessao({ tokenAcesso: "jwt-dev", email: "dev@arestaclimb.com" });
    });
    await waitFor(() => {
      expect(screen.getByText("160")).toBeInTheDocument();
    });
    await user.click(screen.getByLabelText(/Normalizar histórico/i));
    await waitFor(() => {
      expect(screen.getByText("320")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^Clima$/i }));
    await user.click(screen.getByRole("tab", { name: /Explorador de Epochs/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Ponto monitorado/i)).toBeInTheDocument();
    });
    await user.selectOptions(screen.getByLabelText(/Ponto monitorado/i), "est_cipo_1");
    await user.click(screen.getByRole("button", { name: /Sobrepor dia 2026-12-25/i }));
    await waitFor(() => {
      expect(screen.getByRole("img", { name: "Sobreposição de modelos climáticos" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^Dados Abertos$/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /📁 v4/ })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /📁 v4/ }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /compilado\.binarypb/ })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /compilado\.binarypb/ }));
    await waitFor(() => {
      expect(screen.getByText(/Croqui: Serra do Cipó/)).toBeInTheDocument();
    });

    // 5. Sessão admin -> Gestão de Contas (409 anti-lockout no último admin)
    act(() => {
      auth.definirSessao({ tokenAcesso: "jwt-admin", email: "admin@arestaclimb.com" });
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Contas$/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /^Contas$/i }));
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /Revogar/i }).length).toBeGreaterThan(0);
    });
    await user.click(screen.getAllByRole("button", { name: /Revogar/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/ao menos um administrador ativo/i);
    });
  });
});
