// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Serializador YAML 100% determinístico para reconstrução client-side de artefatos `.binarypb`.
 *
 * Regras de fidelidade ao antigo espelho `.yaml`:
 * - Converte `NaN`, `Infinity` e `-Infinity` para `null`;
 * - Em qualquer campo `codigo_wmo` (escalar ou vetor `number[]`), mapeia valores `< 0` para `null`;
 * - Mantém arrays escalares inline (`[1, null, 61]`) e chaves de objetos em ordem lexicográfica estável.
 */

const PALAVRAS_RESERVADAS_YAML = new Set([
  "null",
  "true",
  "false",
  "yes",
  "no",
  "on",
  "off",
  "~",
]);

function ehEscalar(valor: unknown): boolean {
  return (
    valor === null ||
    valor === undefined ||
    typeof valor === "string" ||
    typeof valor === "number" ||
    typeof valor === "boolean"
  );
}

function formatarStringYaml(texto: string): string {
  if (
    texto.length === 0 ||
    PALAVRAS_RESERVADAS_YAML.has(texto.toLowerCase()) ||
    /^[-?:,\[\]{}#&*!|>'"%@`]/.test(texto) ||
    /[:\n\r\t"]/.test(texto) ||
    /^\s|\s$/.test(texto) ||
    /^-?\d+(?:\.\d+)?$/.test(texto)
  ) {
    return JSON.stringify(texto);
  }
  return texto;
}

function formatarEscalarYaml(valor: unknown, ehCodigoWmo: boolean): string {
  if (valor === null || valor === undefined) return "null";
  if (typeof valor === "boolean") return valor ? "true" : "false";
  if (typeof valor === "number") {
    if (!Number.isFinite(valor) || (ehCodigoWmo && valor < 0)) {
      return "null";
    }
    return String(valor);
  }
  return formatarStringYaml(String(valor));
}

function serializarNo(
  valor: unknown,
  nivel: number,
  chaveAtual: string,
): string {
  const indent = "  ".repeat(nivel);
  const ehWmo = chaveAtual === "codigo_wmo" || chaveAtual.startsWith("codigo_wmo_");

  if (ehEscalar(valor)) {
    return formatarEscalarYaml(valor, ehWmo);
  }

  if (Array.isArray(valor)) {
    if (valor.length === 0) return "[]";
    if (valor.every((item) => ehEscalar(item))) {
      return `[${valor.map((item) => formatarEscalarYaml(item, ehWmo)).join(", ")}]`;
    }
    return valor
      .map((item) => {
        if (Array.isArray(item) && item.every((sub) => ehEscalar(sub))) {
          return `${indent}- [${item.map((sub) => formatarEscalarYaml(sub, ehWmo)).join(", ")}]`;
        }
        const bloco = serializarNo(item, nivel + 1, "");
        const linhas = bloco.split("\n");
        const primeira = linhas[0].slice((nivel + 1) * 2);
        const resto = linhas.slice(1).join("\n");
        return resto.length > 0
          ? `${indent}- ${primeira}\n${resto}`
          : `${indent}- ${primeira}`;
      })
      .join("\n");
  }

  const entradas = Object.entries(valor as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));

  if (entradas.length === 0) return "{}";

  return entradas
    .map(([chave, v]) => {
      const chaveFmt = formatarStringYaml(chave);
      const wmoCampo = chave === "codigo_wmo" || chave.startsWith("codigo_wmo_");
      if (ehEscalar(v)) {
        return `${indent}${chaveFmt}: ${formatarEscalarYaml(v, wmoCampo)}`;
      }
      if (Array.isArray(v) && (v.length === 0 || v.every((item) => ehEscalar(item)))) {
        const inline = v.length === 0
          ? "[]"
          : `[${v.map((item) => formatarEscalarYaml(item, wmoCampo)).join(", ")}]`;
        return `${indent}${chaveFmt}: ${inline}`;
      }
      if (
        !Array.isArray(v) &&
        Object.values(v as Record<string, unknown>).every((val) => val === undefined)
      ) {
        return `${indent}${chaveFmt}: {}`;
      }
      const filho = serializarNo(v, nivel + 1, chave);
      return `${indent}${chaveFmt}:\n${filho}`;
    })
    .join("\n");
}

/** Converte qualquer estrutura decodificada de Protobuf para YAML determinístico com quebra final. */
export function serializarParaYamlDeterministico(valor: unknown): string {
  return `${serializarNo(valor, 0, "")}\n`;
}
