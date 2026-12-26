// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { descomprimirJsonGzip } from "./descompressor_gzip.ts";

async function comprimirParaTeste(texto: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(texto);
  const fonte = new ReadableStream<BufferSource>({
    start(controlador) {
      controlador.enqueue(bytes);
      controlador.close();
    },
  });
  const stream = fonte.pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

describe("descompressor_gzip", () => {
  it("descomprime payload .json.gz real via DecompressionStream e devolve objeto JSON", async () => {
    const original = {
      versao_schema: 2,
      fonte_id: "open_meteo_ecmwf_ifs",
      previsoes_por_celula: { c1: { temp_c: [20.5, null, 22] } },
    };
    const bytes = await comprimirParaTeste(JSON.stringify(original));
    const decodificado = await descomprimirJsonGzip<typeof original>(bytes);
    expect(decodificado).toEqual(original);
  });

  it("falha Fail-Fast em bytes gzip corrompidos ou JSON invalido", async () => {
    await expect(
      descomprimirJsonGzip(new Uint8Array([1, 2, 3, 4])),
    ).rejects.toThrow();

    const jsonInvalidoGz = await comprimirParaTeste("{invalido");
    await expect(descomprimirJsonGzip(jsonInvalidoGz)).rejects.toThrow("JSON");
  });
});
