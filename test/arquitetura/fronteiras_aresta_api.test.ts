// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ_REPO = resolve(import.meta.dirname, "..", "..");

function coletarTs(dirRelativo: string): string[] {
  const dirAbs = join(RAIZ_REPO, dirRelativo);
  if (!existsSync(dirAbs)) return [];
  const saida: string[] = [];
  const visitar = (atual: string): void => {
    for (const nome of readdirSync(atual)) {
      const completo = join(atual, nome);
      const info = statSync(completo);
      if (info.isDirectory()) {
        visitar(completo);
      } else if (nome.endsWith(".ts") || nome.endsWith(".tsx")) {
        saida.push(completo);
      }
    }
  };
  visitar(dirAbs);
  return saida;
}

describe("Arquitetura — Fronteiras aresta_api, Espelhamento 1:1 e Anti-Mocking", () => {
  it("proibe rotas /api/v1/painel/* e hosts proprios hardcoded, decoders Protobuf manuais e imports de test/ em src/ e worker/", () => {
    const arquivosProducao = [...coletarTs("src"), ...coletarTs("worker")].filter(
      (arq) => !/\.test\.tsx?$/.test(arq) && !arq.endsWith(".d.ts"),
    );

    const violacoesRotas: string[] = [];
    const violacoesHosts: string[] = [];
    const violacoesProto: string[] = [];
    const violacoesImportTest: string[] = [];

    for (const arq of arquivosProducao) {
      const rel = relative(RAIZ_REPO, arq).replace(/\\/g, "/");
      const conteudo = readFileSync(arq, "utf8");
      if (/["'`]\/api\/v1\/painel\//.test(conteudo)) {
        violacoesRotas.push(rel);
      }
      if (
        /https:\/\/[a-z0-9-]+\.supabase\.co|serving\.arestaclimb\.com|dinamico\.arestaclimb\.com/.test(
          conteudo,
        )
      ) {
        violacoesHosts.push(rel);
      }
      if (
        /\bnew\s+LeitorWire\b|\bprotobufjs\b/.test(conteudo) &&
        !rel.startsWith("aresta_api/")
      ) {
        violacoesProto.push(rel);
      }
      if (/from\s+["'](?:\.\.\/)+test\//.test(conteudo)) {
        violacoesImportTest.push(rel);
      }
    }

    expect(violacoesRotas).toEqual([]);
    expect(violacoesHosts).toEqual([]);
    expect(violacoesProto).toEqual([]);
    expect(violacoesImportTest).toEqual([]);
  });

  it("exige espelhamento 1:1 de testes para todo modulo de producao em src/, worker/ e bibliotecas test/fakes/", () => {
    const arquivosProducao = [
      ...coletarTs("src"),
      ...coletarTs("worker"),
      ...coletarTs("test/fakes"),
    ].filter((arq) => !/\.test\.tsx?$/.test(arq) && !arq.endsWith(".d.ts"));

    const semTesteEspelhado: string[] = [];
    for (const arq of arquivosProducao) {
      const ext = extname(arq);
      const esperado = arq.slice(0, -ext.length) + `.test${ext}`;
      if (!existsSync(esperado)) {
        semTesteEspelhado.push(relative(RAIZ_REPO, arq).replace(/\\/g, "/"));
      }
    }

    expect(semTesteEspelhado).toEqual([]);
  });

  it("proibe uso de vi.mock e vi.doMock em toda a suite de testes (Principio V - Anti-Mocking)", () => {
    const arquivosTeste = [
      ...coletarTs("src"),
      ...coletarTs("worker"),
      ...coletarTs("test"),
    ].filter((arq) => /\.test\.tsx?$/.test(arq));

    const violacoesViMock: string[] = [];
    for (const arq of arquivosTeste) {
      const rel = relative(RAIZ_REPO, arq).replace(/\\/g, "/");
      if (rel === "test/arquitetura/fronteiras_aresta_api.test.ts") continue;
      const conteudo = readFileSync(arq, "utf8");
      if (/\bvi\.(?:mock|doMock)\s*\(/.test(conteudo)) {
        violacoesViMock.push(rel);
      }
    }

    expect(violacoesViMock).toEqual([]);
  });
});
