// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ_REPO = resolve(import.meta.dirname, "..", "..");
const DIRETORIOS_IGNORADOS = new Set([
  ".git",
  "node_modules",
  "dist",
  "coverage",
  ".wrangler",
  "aresta_api",
]);
const EXTENSOES_BARRA = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".jsonc"]);
const EXTENSOES_HASH = new Set([".yml", ".yaml"]);

function coletarArquivosRepositorio(dirAtual: string, acumulador: string[]): void {
  for (const entrada of readdirSync(dirAtual)) {
    if (DIRETORIOS_IGNORADOS.has(entrada)) continue;
    const caminhoCompleto = join(dirAtual, entrada);
    const info = statSync(caminhoCompleto);
    if (info.isDirectory()) {
      coletarArquivosRepositorio(caminhoCompleto, acumulador);
    } else {
      acumulador.push(caminhoCompleto);
    }
  }
}

export function deveValidarCabecalhoSpdx(caminhoRelativoPosix: string): boolean {
  const ext = extname(caminhoRelativoPosix).toLowerCase();
  if (
    EXTENSOES_BARRA.has(ext) ||
    EXTENSOES_HASH.has(ext) ||
    ext === ".css" ||
    ext === ".html"
  ) {
    return true;
  }
  return (
    caminhoRelativoPosix === ".env.example" ||
    caminhoRelativoPosix === "public/_headers"
  );
}

export function possuiCabecalhoSpdxValido(
  caminhoRelativoPosix: string,
  conteudo: string,
): boolean {
  const linhas = conteudo.replace(/^\uFEFF/, "").split(/\r?\n/);
  const ext = extname(caminhoRelativoPosix).toLowerCase();
  let indice = 0;

  if (linhas[0]?.startsWith("#!")) {
    indice = 1;
  }
  if (ext === ".html" && linhas[indice]?.trim().toLowerCase() === "<!doctype html>") {
    indice += 1;
  }

  const l1 = (linhas[indice] ?? "").trim();
  const l2 = (linhas[indice + 1] ?? "").trim();

  if (ext === ".css") {
    return (
      /^\/\*\s*SPDX-FileCopyrightText: Copyright \(C\) 202[6-9](?:-20\d{2})? Aresta Climb Contributors\s*\*\/$/.test(
        l1,
      ) && l2 === "/* SPDX-License-Identifier: MPL-2.0 */"
    );
  }
  if (ext === ".html") {
    return (
      /^<!--\s*SPDX-FileCopyrightText: Copyright \(C\) 202[6-9](?:-20\d{2})? Aresta Climb Contributors\s*-->$/.test(
        l1,
      ) && l2 === "<!-- SPDX-License-Identifier: MPL-2.0 -->"
    );
  }

  const prefixo = EXTENSOES_BARRA.has(ext) ? "//" : "#";
  const regexCopyright = new RegExp(
    `^${prefixo} SPDX-FileCopyrightText: Copyright \\(C\\) 202[6-9](?:-20\\d{2})? Aresta Climb Contributors$`,
  );
  return regexCopyright.test(l1) && l2 === `${prefixo} SPDX-License-Identifier: MPL-2.0`;
}

describe("Arquitetura — Cabeçalhos SPDX MPL-2.0 obrigatórios", () => {
  it("valida formatos aceitos e rejeita arquivos sem copyright, sem licença ou ano anterior a 2026", () => {
    expect(
      possuiCabecalhoSpdxValido(
        "src/exemplo.ts",
        "// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors\n// SPDX-License-Identifier: MPL-2.0\nexport const x = 1;",
      ),
    ).toBe(true);
    expect(
      possuiCabecalhoSpdxValido(
        "index.html",
        "<!doctype html>\n<!-- SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors -->\n<!-- SPDX-License-Identifier: MPL-2.0 -->",
      ),
    ).toBe(true);
    expect(
      possuiCabecalhoSpdxValido(
        "src/estilos.css",
        "/* SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors */\n/* SPDX-License-Identifier: MPL-2.0 */",
      ),
    ).toBe(true);
    expect(
      possuiCabecalhoSpdxValido(
        "public/_headers",
        "# SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors\n# SPDX-License-Identifier: MPL-2.0\n/*",
      ),
    ).toBe(true);
    expect(
      possuiCabecalhoSpdxValido(
        "src/sem_licenca.ts",
        "// SPDX-FileCopyrightText: Copyright (C) 2025 Aresta Climb Contributors\n// SPDX-License-Identifier: MIT",
      ),
    ).toBe(false);
    expect(possuiCabecalhoSpdxValido("src/vazio.ts", "export const a = 1;")).toBe(
      false,
    );
  });

  it("exige cabeçalho SPDX MPL-2.0 em 100% dos arquivos-fonte, estilos, HTML, YAML, JSONC, _headers e .env.example", () => {
    const todosArquivos: string[] = [];
    coletarArquivosRepositorio(RAIZ_REPO, todosArquivos);

    const violacoes: string[] = [];
    let totalAuditados = 0;

    for (const caminhoAbsoluto of todosArquivos) {
      const relativoPosix = relative(RAIZ_REPO, caminhoAbsoluto).replace(/\\/g, "/");
      if (!deveValidarCabecalhoSpdx(relativoPosix)) continue;
      totalAuditados += 1;
      const conteudo = readFileSync(caminhoAbsoluto, "utf8");
      if (!possuiCabecalhoSpdxValido(relativoPosix, conteudo)) {
        violacoes.push(relativoPosix);
      }
    }

    expect(totalAuditados).toBeGreaterThan(0);
    expect(violacoes).toEqual([]);
  });

  it("exige license MPL-2.0 declarada em package.json", () => {
    const pkg = JSON.parse(
      readFileSync(join(RAIZ_REPO, "package.json"), "utf8"),
    ) as { license?: string };
    expect(pkg.license).toBe("MPL-2.0");
  });
});
