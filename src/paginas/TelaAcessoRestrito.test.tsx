// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TelaAcessoRestrito } from "./TelaAcessoRestrito.tsx";

describe("TelaAcessoRestrito", () => {
  it("exibe e-mail autenticado sem papel e aciona callback de logout", async () => {
    const user = userEvent.setup();
    let saiu = false;
    render(
      <TelaAcessoRestrito
        email="externo@exemplo.com"
        onSair={() => {
          saiu = true;
        }}
      />,
    );

    expect(screen.getByText(/Acesso Restrito/i)).toBeInTheDocument();
    expect(screen.getByText(/externo@exemplo\.com/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Sair/i }));
    expect(saiu).toBe(true);
  });
});
