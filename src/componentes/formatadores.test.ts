// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import {
  baixarTextoComoArquivo,
  calcularIntervaloPadraoUtc,
  formatarBytes,
  formatarDataUtc,
  formatarDuracaoSegundos,
  formatarNumeroPtBr,
  formatarPercentual,
  formatarVariacaoPct,
  unirDatasOrdenadas,
  validarJanelaDatasUtc,
} from "./formatadores.ts";

describe("formatadores", () => {
  it("formata numeros, percentuais, variacoes, bytes, duracoes e datas UTC em PT-BR", () => {
    expect(formatarNumeroPtBr(null)).toBe("—");
    expect(formatarNumeroPtBr(1250)).toContain("1.250");
    expect(formatarPercentual(null)).toBe("—");
    expect(formatarPercentual(99.5)).toBe("99,5%");
    expect(formatarVariacaoPct(null)).toBe("—");
    expect(formatarVariacaoPct(12.5)).toBe("+12,5%");
    expect(formatarVariacaoPct(-4)).toBe("-4,0%");
    expect(formatarBytes(null)).toBe("—");
    expect(formatarBytes(500)).toBe("500 B");
    expect(formatarBytes(2048)).toBe("2,0 KB");
    expect(formatarBytes(5_242_880)).toBe("5,0 MB");
    expect(formatarBytes(2_147_483_648)).toBe("2,00 GB");
    expect(formatarBytes(1_099_511_627_776)).toBe("1,00 TiB");
    expect(formatarDuracaoSegundos(null)).toBe("—");
    expect(formatarDuracaoSegundos(45)).toBe("45s");
    expect(formatarDuracaoSegundos(215)).toBe("3m 35s");

    const ref = new Date("2026-12-26T12:00:00Z");
    expect(formatarDataUtc(ref)).toBe("2026-12-26");
    expect(calcularIntervaloPadraoUtc(7, ref)).toEqual({
      inicio: "2026-12-20",
      fim: "2026-12-26",
    });
    expect(validarJanelaDatasUtc("2026-12-20", "2026-12-26", 90)).toBeNull();
    expect(validarJanelaDatasUtc("2026-12-27", "2026-12-26", 90)).toContain("Período inválido");
    expect(validarJanelaDatasUtc("2026-01-01", "2026-12-26", 90)).toContain("90 dias");
    expect(
      unirDatasOrdenadas(
        [{ data: "2026-12-26" }, { data: "2026-12-24" }],
        [{ data: "2026-12-25" }, { data: "2026-12-26" }],
      ),
    ).toEqual(["2026-12-24", "2026-12-25", "2026-12-26"]);
  });

  it("aciona download seguro de arquivo texto criando e revogando ObjectURL", () => {
    let urlRevogada = "";
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => "blob:teste-download";
    URL.revokeObjectURL = (u: string) => {
      urlRevogada = u;
    };
    try {
      baixarTextoComoArquivo("conteudo", "teste.yaml", "text/yaml");
      expect(urlRevogada).toBe("blob:teste-download");
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });
});
