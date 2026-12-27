// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Descompressor client-side de micro-arquivos `.json.gz` usando a Web Streams API
 * nativa (`DecompressionStream('gzip')`), evitando custo de CPU no Cloudflare Worker.
 */

/** Descomprime bytes gzip e faz parse JSON em modo Fail-Fast. */
export async function descomprimirJsonGzip<T = Record<string, unknown>>(
  bytesGzip: Uint8Array,
): Promise<T> {
  const copia = new Uint8Array(bytesGzip);
  const fonte = new ReadableStream<BufferSource>({
    start(controlador) {
      controlador.enqueue(copia);
      controlador.close();
    },
  });
  const stream = fonte.pipeThrough(new DecompressionStream("gzip"));
  const texto = await new Response(stream).text();
  try {
    return JSON.parse(texto) as T;
  } catch {
    throw new Error("Payload descomprimido não contém JSON válido.");
  }
}
