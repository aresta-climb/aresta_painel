// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ClientePainelApiFake } from "../../test/fakes/cliente_painel_api_fake.ts";
import { PaginaGestaoContas } from "./PaginaGestaoContas.tsx";

describe("PaginaGestaoContas", () => {
  it("lista contas e auditoria, cria autor de croqui, revoga conta e exibe erro 409 anti-lockout", async () => {
    const user = userEvent.setup();
    const api = new ClientePainelApiFake();

    render(<PaginaGestaoContas token="jwt-admin" api={api} />);

    await waitFor(() => {
      expect(screen.getAllByText("admin@arestaclimb.com").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText("CONTA_CRIADA")).toBeInTheDocument();

    // Cria novo autor_croqui usando sugestão do catálogo carregado via serving + digitação manual
    await user.type(screen.getByLabelText(/E-mail da conta/i), "novo-autor@arestaclimb.com");
    await user.selectOptions(screen.getByLabelText(/^Papel$/i), "autor_croqui");
    await user.click(screen.getByRole("button", { name: /Serra do Cipó \(br_mg_cipo\)/i }));
    await user.type(screen.getByLabelText(/Croquis permitidos/i), ", br_rj_urca");
    await user.click(screen.getByRole("button", { name: /Salvar conta/i }));

    await waitFor(() => {
      expect(screen.getByText("novo-autor@arestaclimb.com")).toBeInTheDocument();
    });

    // Tenta revogar último admin vinculado -> exibe erro 409 explícito
    const botoesRevogar = screen.getAllByRole("button", { name: /Revogar/i });
    await user.click(botoesRevogar[0]);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/ao menos um administrador ativo/i);
    });

    // Revoga a conta recém-criada com sucesso
    await user.click(botoesRevogar[botoesRevogar.length - 1]);
    await waitFor(() => {
      expect(screen.getByText(/Acesso revogado com sucesso/i)).toBeInTheDocument();
    });
  });

  it("exibe erro explicito quando falha ao carregar contas ou ao salvar conta", async () => {
    const user = userEvent.setup();
    const apiBase = new ClientePainelApiFake();
    const apiComFalha: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        listarContas: () => Promise.reject(new Error("Falha ao listar contas")),
        salvarConta: () => Promise.reject(new Error("Falha ao salvar conta")),
      },
    );

    render(<PaginaGestaoContas token="jwt-admin" api={apiComFalha} />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Falha ao listar contas");
    });

    await user.type(screen.getByLabelText(/E-mail da conta/i), "dev2@arestaclimb.com");
    await user.click(screen.getByRole("button", { name: /Salvar conta/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Falha ao salvar conta");
    });
  });

  it("exibe badge Admin protegido sem botao Revogar e bloqueia rebaixamento via formulario", async () => {
    const user = userEvent.setup();
    const api = new ClientePainelApiFake();
    api.contas.unshift({
      id: "00000000-0000-4000-8000-000000000099",
      email_normalizado: "fundador@arestaclimb.com",
      user_id: "u-fundador",
      papel: "admin",
      ativo: true,
      protegido: true,
      croquis_permitidos: [],
      criado_em: "2026-12-01T00:00:00Z",
      atualizado_em: "2026-12-01T00:00:00Z",
    });

    render(<PaginaGestaoContas token="jwt-admin" api={api} />);

    await waitFor(() => {
      expect(screen.getByText("fundador@arestaclimb.com")).toBeInTheDocument();
    });
    expect(screen.getByText("Admin protegido")).toBeInTheDocument();
    // 3 contas ativas, mas apenas 2 possuem botão Revogar (a protegida não possui)
    expect(screen.getAllByRole("button", { name: /Revogar/i })).toHaveLength(2);

    // Tentar rebaixar o admin protegido pelo formulário exibe erro 409 do backend
    await user.type(screen.getByLabelText(/E-mail da conta/i), "fundador@arestaclimb.com");
    await user.selectOptions(screen.getByLabelText(/^Papel$/i), "dev");
    await user.click(screen.getByRole("button", { name: /Salvar conta/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/administrador protegido/i);
    });
  });
});
