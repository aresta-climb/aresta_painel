// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ClientePainelApiFake } from "../../test/fakes/cliente_painel_api_fake.ts";
import { RelatorSentryPainelFake } from "../../test/fakes/relator_sentry_fake.ts";
import { PaginaDadosAbertos } from "./PaginaDadosAbertos.tsx";

describe("PaginaDadosAbertos", () => {
  it("navega buckets serving e dinamico, decodifica .binarypb com abas Estruturada/YAML/JSON e trata texto e binario opaco", async () => {
    const user = userEvent.setup();
    const api = new ClientePainelApiFake();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => "blob:dados";
    URL.revokeObjectURL = () => {};
    let copiado = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (texto: string) => {
          copiado = texto;
        },
      },
    });

    try {
      render(<PaginaDadosAbertos token="jwt-dev" api={api} />);

      // 1. Arquivo texto não-binarypb (LICENCA.txt)
      await waitFor(() => {
        expect(screen.getByRole("button", { name: /LICENCA\.txt/ })).toBeInTheDocument();
      });
      await user.click(screen.getByRole("button", { name: /LICENCA\.txt/ }));
      await waitFor(() => {
        expect(screen.getByText(/Licença CC-BY-SA 4\.0/)).toBeInTheDocument();
      });
      await user.click(screen.getByRole("button", { name: /Copiar conteúdo/i }));
      expect(copiado).toContain("CC-BY-SA");
      await user.click(screen.getByRole("button", { name: /Baixar arquivo/i }));

      // 2. Arquivo binário opaco (v4/catalogo.db)
      await user.click(screen.getByRole("button", { name: /catalogo\.db/ }));
      await waitFor(() => {
        expect(screen.getByText(/Arquivo binário opaco/i)).toBeInTheDocument();
      });
      await user.click(screen.getByRole("button", { name: /Baixar binário/i }));

      // 3. Entra na pasta v4/ e decodifica compilado.binarypb
      await user.click(screen.getByRole("button", { name: /📁 v4/ }));
      await waitFor(() => {
        expect(screen.getByRole("button", { name: /compilado\.binarypb/ })).toBeInTheDocument();
      });
      await user.click(screen.getByRole("button", { name: /compilado\.binarypb/ }));
      await waitFor(() => {
        expect(screen.getByText(/Croqui: Serra do Cipó/)).toBeInTheDocument();
      });

      // Alterna abas YAML e JSON e testa Copiar/Baixar
      await user.click(screen.getByRole("tab", { name: /YAML Reconstruído/i }));
      expect(screen.getByText(/nome: Serra do Cipó/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /Copiar/i }));
      expect(copiado).toContain("Serra do Cipó");
      await user.click(screen.getByRole("button", { name: /Baixar \.yaml/i }));
      await user.click(screen.getByRole("button", { name: /Baixar \.json/i }));

      await user.click(screen.getByRole("tab", { name: /JSON Decodificado/i }));
      expect(screen.getByText(/"id": "br_mg_cipo"/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /Copiar/i }));
      expect(copiado).toContain('"id": "br_mg_cipo"');
      await user.click(screen.getByRole("tab", { name: /Visualização Estruturada/i }));

      // Volta para a raiz via breadcrumb
      await user.click(screen.getByRole("button", { name: /^Raiz$/i }));
      await waitFor(() => {
        expect(screen.getByRole("button", { name: /LICENCA\.txt/ })).toBeInTheDocument();
      });

      // 4. Alterna para bucket aresta-dinamico e decodifica previsao.binarypb (codigo_wmo -1 -> null e NaN -> null)
      await user.click(screen.getByRole("button", { name: /aresta-dinamico/i }));
      await waitFor(() => {
        expect(screen.getByRole("button", { name: /previsao\.binarypb/ })).toBeInTheDocument();
      });
      await user.click(screen.getByRole("button", { name: /previsao\.binarypb/ }));
      await waitFor(() => {
        expect(screen.getByText(/Previsão Detalhada: br_mg_cipo/)).toBeInTheDocument();
      });
      await user.click(screen.getByRole("tab", { name: /YAML Reconstruído/i }));
      expect(screen.getByText(/codigo_wmo: \[1, null\]/)).toBeInTheDocument();
      expect(screen.getByText(/temp_c: \[21, null\]/)).toBeInTheDocument();

      // Volta ao bucket aresta-serving
      await user.click(screen.getByRole("button", { name: /aresta-serving/i }));
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it("suporta paginacao via proximo_cursor, reporta falha local de decodificacao ao Sentry e exibe erro", async () => {
    const user = userEvent.setup();
    const apiBase = new ClientePainelApiFake();
    const sentry = new RelatorSentryPainelFake();
    let pagina = 0;
    const apiPaginada: typeof apiBase = Object.assign(
      Object.create(Object.getPrototypeOf(apiBase)),
      apiBase,
      {
        listarDadosAbertos: () => {
          pagina += 1;
          if (pagina === 1) {
            return Promise.resolve({
              bucket: "serving" as const,
              prefixo: "",
              proximo_cursor: "cur-2",
              itens: [
                {
                  chave: "v4/desconhecido.binarypb",
                  nome: "desconhecido.binarypb",
                  eh_pasta: false,
                  tamanho_bytes: 16,
                  atualizado_em: "2026-12-26T00:00:00Z",
                  etag: "e1",
                },
              ],
            });
          }
          return Promise.reject(new Error("Falha ao listar página 2"));
        },
        obterObjetoDadosAbertos: () => Promise.resolve(new Uint8Array([1, 2, 3])),
      },
    );

    render(
      <PaginaDadosAbertos token="jwt-dev" api={apiPaginada} relatorSentry={sentry} />,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Carregar mais/i })).toBeInTheDocument();
    });

    // HTTP 200 com .binarypb não reconhecido -> erro local de decodificação reportado ao Sentry
    await user.click(screen.getByRole("button", { name: /desconhecido\.binarypb/ }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Padrão \.binarypb não reconhecido/);
    });
    expect(sentry.eventos).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: /Carregar mais/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Falha ao listar página 2");
    });
  });
});
