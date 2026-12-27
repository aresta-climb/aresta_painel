// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { RelatorSentryPainelFake } from "../../test/fakes/relator_sentry_fake.ts";
import { LimiteErroPainel } from "./LimiteErroPainel.tsx";

function ComponenteQueExplode({ explodir }: { explodir: boolean }) {
  if (explodir) {
    throw new Error("Falha inesperada na árvore React");
  }
  return <p>Conteúdo recuperado</p>;
}

describe("LimiteErroPainel", () => {
  it("captura erro de renderizacao, reporta ao Sentry e permite recuperar com Tentar novamente", async () => {
    const user = userEvent.setup();
    const relator = new RelatorSentryPainelFake();
    const origError = console.error;
    console.error = () => {};

    try {
      const { rerender } = render(
        <LimiteErroPainel relatorSentry={relator}>
          <ComponenteQueExplode explodir={true} />
        </LimiteErroPainel>,
      );

      expect(screen.getByText(/Ocorreu um erro inesperado/i)).toBeInTheDocument();
      expect(screen.getByText(/Falha inesperada na árvore React/)).toBeInTheDocument();
      expect(relator.eventos).toHaveLength(1);

      rerender(
        <LimiteErroPainel relatorSentry={relator}>
          <ComponenteQueExplode explodir={false} />
        </LimiteErroPainel>,
      );
      await user.click(screen.getByRole("button", { name: /Tentar novamente/i }));
      expect(screen.getByText("Conteúdo recuperado")).toBeInTheDocument();
    } finally {
      console.error = origError;
    }
  });
});
