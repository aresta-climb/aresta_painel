// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { codificarPrevisaoPicoDetalhada } from "../../aresta_api/proto/generated/ts/dinamico.ts";
import { codificarIndice } from "../../aresta_api/proto/generated/ts/indice.ts";
import { descomprimirJsonGzip } from "../../src/decodificadores/descompressor_gzip.ts";
import { decodificarObjetoDadosAbertos } from "../../src/decodificadores/resolvedor_proto.ts";

describe("Escala Determinística (Anti-Flaky) — Decodificadores e Clima", () => {
  it("decodifica indice com 500 croquis, previsao com 240 passos horarios e gzip de 200 celulas sem perda", async () => {
    // 1) Catálogo fixo de 500 croquis
    const bytes500 = codificarIndice({
      versao_catalogo: "2026-12-26",
      croquis: Array.from({ length: 500 }, (_, i) => ({
        id: `br_mg_pico_${String(i).padStart(4, "0")}`,
        croqui_uid: `uid-${i}`,
        nome: `Pico Sintético ${i}`,
        cidade: "Cidade",
        estado: "MG",
        caminho_relativo: `v4/br_mg_pico_${String(i).padStart(4, "0")}/compilado.binarypb`,
        checksum_sha256_croqui: "a".repeat(64),
        checksum_sha256_thumbnail: "b".repeat(64),
      })),
    });
    const dec500 = decodificarObjetoDadosAbertos(
      "serving",
      "v4/indice.binarypb",
      bytes500,
    );
    expect(dec500.resumo.itens).toBe(500);
    expect(dec500.yaml).toContain("br_mg_pico_0499");

    // 2) Previsão fixa de 240 passos horários com NaN e codigo_wmo -1
    const bytes240 = codificarPrevisaoPicoDetalhada({
      pico_id: "br_mg_cipo",
      gerado_em: "2026-12-26T00:00:00Z",
      alertas_inmet: [],
      series: [
        {
          fonte_id: "open_meteo_gfs",
          nome_fonte: "NOAA GFS",
          coletado_em: "2026-12-26T00:00:00Z",
          rodada_modelo_utc: "2026-12-26T00:00:00Z",
          inicio_utc: "2026-12-26T00:00:00Z",
          passo_horas: 1,
          horizonte_horas: 240,
          resolucao_nativa_horas: 1,
          temp_c: Array.from({ length: 240 }, (_, i) => (i % 25 === 0 ? Number.NaN : 18 + (i % 10))),
          ponto_orvalho_c: [],
          umidade_pct: [],
          chuva_mm: Array.from({ length: 240 }, (_, i) => (i % 12 === 0 ? 1.5 : 0)),
          prob_chuva_pct: [],
          vento_kmh: [],
          rajada_kmh: [],
          vento_dir_graus: [],
          radiacao_solar_wm2: [],
          codigo_wmo: Array.from({ length: 240 }, (_, i) => (i % 10 === 0 ? -1 : 3)),
          indice_uv: [],
          indice_uv_ceu_limpo: [],
          neblina_pct: [],
        },
      ],
    });
    const dec240 = decodificarObjetoDadosAbertos(
      "dinamico",
      "v1/picos/br_mg_cipo/previsao.binarypb",
      bytes240,
    );
    expect(dec240.yaml).not.toContain("NaN");
    expect(dec240.yaml).toContain("codigo_wmo: [null, 3,");
    expect(dec240.yaml).not.toContain("codigo_wmo: [-1");

    // 3) Micro-arquivo gzip de 200 células
    const celulas: Record<string, { temp_c: number[] }> = {};
    for (let i = 0; i < 200; i++) {
      celulas[`cel_${i}`] = { temp_c: [20, 21, 22] };
    }
    const bytesJson = new TextEncoder().encode(
      JSON.stringify({ previsoes_por_celula: celulas }),
    );
    const fonte = new ReadableStream<BufferSource>({
      start(controlador) {
        controlador.enqueue(bytesJson);
        controlador.close();
      },
    });
    const stream = fonte.pipeThrough(new CompressionStream("gzip"));
    const gzBytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const parsed = await descomprimirJsonGzip<{
      previsoes_por_celula: Record<string, { temp_c: number[] }>;
    }>(gzBytes);
    expect(Object.keys(parsed.previsoes_por_celula)).toHaveLength(200);
  });
});
