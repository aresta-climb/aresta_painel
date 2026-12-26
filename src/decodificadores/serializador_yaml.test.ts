// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { serializarParaYamlDeterministico } from "./serializador_yaml.ts";

describe("serializador_yaml", () => {
  it("converte NaN, Infinity e valores negativos em codigo_wmo (escalar e array) para null", () => {
    const yaml = serializarParaYamlDeterministico({
      pico_id: "br_mg_cipo",
      temp_c: [21.5, Number.NaN, Number.POSITIVE_INFINITY],
      codigo_wmo: [1, -1, 61],
      codigo_wmo_escalar: -1,
      vazio: [],
      objeto_vazio: {},
      ativo: true,
      nota: "linha 1\nlinha 2",
      reservada: "null",
      com_dois_pontos: "a: b",
    });

    expect(yaml).toContain("pico_id: br_mg_cipo");
    expect(yaml).toContain("temp_c: [21.5, null, null]");
    expect(yaml).toContain("codigo_wmo: [1, null, 61]");
    expect(yaml).toContain("vazio: []");
    expect(yaml).toContain("objeto_vazio: {}");
    expect(yaml).toContain("ativo: true");
    expect(yaml).toContain('reservada: "null"');
    expect(yaml).toContain('com_dois_pontos: "a: b"');
    expect(yaml).toContain('nota: "linha 1\\nlinha 2"');
  });

  it("serializa arrays de objetos e chaves ordenadas deterministicamente", () => {
    const yaml = serializarParaYamlDeterministico({
      z_campo: null,
      a_lista: [
        { b: 2, a: "ok" },
        { a: "vazio", nested: { x: 1, codigo_wmo: -1 } },
      ],
    });

    expect(yaml.indexOf("a_lista:")).toBeLessThan(yaml.indexOf("z_campo:"));
    expect(yaml).toContain("  - a: ok\n    b: 2");
    expect(yaml).toContain("codigo_wmo: null");
  });

  it("trata raiz escalar, lista vazia, lista escalar, objeto vazio, objeto de 1 campo em lista ou array de arrays", () => {
    expect(serializarParaYamlDeterministico("texto")).toBe("texto\n");
    expect(serializarParaYamlDeterministico([])).toBe("[]\n");
    expect(serializarParaYamlDeterministico([1, 2])).toBe("[1, 2]\n");
    expect(serializarParaYamlDeterministico({})).toBe("{}\n");
    expect(serializarParaYamlDeterministico([{ unico: 1 }])).toBe("- unico: 1\n");
    expect(serializarParaYamlDeterministico([[1, 2], [3]])).toBe(
      "- [1, 2]\n- [3]\n",
    );
  });
});
