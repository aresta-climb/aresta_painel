// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AutenticacaoSupabaseFake } from "../../test/fakes/autenticacao_supabase_fake.ts";
import { TelaLogin } from "./TelaLogin.tsx";

describe("TelaLogin", () => {
  it("executa fluxo OTP em 2 etapas, login com Google e exibe erro explicito em falha", async () => {
    const user = userEvent.setup();
    const auth = new AutenticacaoSupabaseFake();

    render(<TelaLogin autenticacao={auth} />);
    await user.type(screen.getByLabelText(/E-mail/i), "dev@arestaclimb.com");
    await user.click(screen.getByRole("button", { name: /Enviar código/i }));

    expect(auth.emailsOtpSolicitados).toEqual(["dev@arestaclimb.com"]);
    expect(screen.getByLabelText(/Código de verificação/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Código de verificação/i), "654321");
    await user.click(screen.getByRole("button", { name: /Confirmar código/i }));
    expect((await auth.obterSessaoAtual())?.email).toBe("dev@arestaclimb.com");

    // Voltar e testar Google + falha explícita
    await user.click(screen.getByRole("button", { name: /Entrar com Google/i }));
    expect((await auth.obterSessaoAtual())?.tokenAcesso).toBe("jwt-google-fake");

    auth.erroForcado = "Código OTP expirado";
    await user.click(screen.getByRole("button", { name: /Confirmar código/i }));
    expect(screen.getByRole("alert")).toHaveTextContent("Código OTP expirado");

    await user.click(screen.getByRole("button", { name: /Trocar e-mail/i }));
    await user.click(screen.getByRole("button", { name: /Enviar código/i }));
    expect(screen.getByRole("alert")).toHaveTextContent("Código OTP expirado");

    await user.click(screen.getByRole("button", { name: /Entrar com Google/i }));
    expect(screen.getByRole("alert")).toHaveTextContent("Código OTP expirado");
  });
});
