// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Módulo 6: Explorador Client-Side de Dados Abertos (`aresta-serving` e `aresta-dinamico`),
 * decodificando `.binarypb` no navegador via `aresta_api/proto/generated/ts/` com
 * reconstrução YAML determinística, visualização estruturada/JSON e suporte a arquivos
 * texto e binários opacos.
 */

import { useCallback, useEffect, useState } from "react";
import type { ObjetoDadosAbertos } from "../../aresta_api/openapi/generated/ts/painel.ts";
import {
  baixarTextoComoArquivo,
  formatarBytes,
} from "../componentes/formatadores.ts";
import {
  type BucketPublicoDados,
  classificarObjetoDadosAbertos,
  decodificarObjetoDadosAbertos,
  type ResultadoDecodificacaoProto,
} from "../decodificadores/resolvedor_proto.ts";
import {
  ErroHttpPainel,
  type InterfaceClientePainelApi,
} from "../servicos/cliente_painel_api.ts";
import {
  type InterfaceRelatorSentryPainel,
  reportarErroPainel,
} from "../servicos/telemetria_sentry.ts";

export interface PropsPaginaDadosAbertos {
  token: string;
  api: InterfaceClientePainelApi;
  relatorSentry?: InterfaceRelatorSentryPainel;
}

type EstadoInspecaoObjeto =
  | { tipo: "binarypb"; chave: string; resultado: ResultadoDecodificacaoProto }
  | { tipo: "texto"; chave: string; conteudo: string }
  | { tipo: "binario_opaco"; chave: string; bytes: Uint8Array };

function baixarBinario(bytes: Uint8Array, nomeArquivo: string): void {
  const blob = new Blob([bytes as BlobPart], {
    type: "application/octet-stream",
  });
  const url = URL.createObjectURL(blob);
  const ancora = document.createElement("a");
  ancora.href = url;
  ancora.download = nomeArquivo;
  ancora.click();
  URL.revokeObjectURL(url);
}

/** Navegador R2 e decodificador `.binarypb` 100% client-side. */
export function PaginaDadosAbertos({
  token,
  api,
  relatorSentry,
}: PropsPaginaDadosAbertos) {
  const [bucket, setBucket] = useState<BucketPublicoDados>("serving");
  const [prefixo, setPrefixo] = useState("");
  const [itens, setItens] = useState<ObjetoDadosAbertos[]>([]);
  const [proximoCursor, setProximoCursor] = useState<string | null>(null);
  const [inspecao, setInspecao] = useState<EstadoInspecaoObjeto | null>(null);
  const [abaVisao, setAbaVisao] = useState<"estruturada" | "yaml" | "json">(
    "estruturada",
  );
  const [erro, setErro] = useState<string | null>(null);

  const carregarLista = useCallback(
    async (
      bucketAlvo: BucketPublicoDados,
      prefixoAlvo: string,
      cursor?: string,
    ) => {
      setErro(null);
      try {
        const resp = await api.listarDadosAbertos(token, {
          bucket: bucketAlvo,
          prefixo: prefixoAlvo || undefined,
          cursor,
        });
        setItens((anteriores) =>
          cursor ? [...anteriores, ...resp.itens] : resp.itens,
        );
        setProximoCursor(resp.proximo_cursor);
      } catch (falha) {
        setErro((falha as Error).message);
      }
    },
    [api, token],
  );

  useEffect(() => {
    void carregarLista(bucket, prefixo);
  }, [carregarLista, bucket, prefixo]);

  function selecionarBucket(novo: BucketPublicoDados): void {
    setBucket(novo);
    setPrefixo("");
    setInspecao(null);
  }

  async function aoAbrirObjeto(item: ObjetoDadosAbertos): Promise<void> {
    if (item.eh_pasta) {
      setPrefixo(item.chave);
      setInspecao(null);
      return;
    }
    setErro(null);
    try {
      const bytes = await api.obterObjetoDadosAbertos(token, {
        bucket,
        chave: item.chave,
      });
      const classe = classificarObjetoDadosAbertos(bucket, item.chave);
      if (classe === "binarypb") {
        const resultado = decodificarObjetoDadosAbertos(
          bucket,
          item.chave,
          bytes,
        );
        setInspecao({ tipo: "binarypb", chave: item.chave, resultado });
        setAbaVisao("estruturada");
      } else if (classe === "texto") {
        setInspecao({
          tipo: "texto",
          chave: item.chave,
          conteudo: new TextDecoder().decode(bytes),
        });
      } else {
        setInspecao({ tipo: "binario_opaco", chave: item.chave, bytes });
      }
    } catch (falha) {
      if (!(falha instanceof ErroHttpPainel)) {
        reportarErroPainel(
          falha,
          { modulo: "dados_abertos", bucket, chave: item.chave },
          relatorSentry,
        );
      }
      setErro((falha as Error).message);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">
            Explorador de Dados Abertos (.binarypb)
          </h2>
          <p className="text-sm text-slate-400">
            Decodificação local no navegador para inspecionar e reconstruir YAML
            dos buckets públicos R2.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => selecionarBucket("serving")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              bucket === "serving"
                ? "bg-emerald-600 text-white"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            aresta-serving
          </button>
          <button
            type="button"
            onClick={() => selecionarBucket("dinamico")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              bucket === "dinamico"
                ? "bg-emerald-600 text-white"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            aresta-dinamico
          </button>
        </div>
      </header>

      <nav className="flex items-center gap-2 text-xs text-slate-400">
        <button
          type="button"
          onClick={() => {
            setPrefixo("");
            setInspecao(null);
          }}
          className="rounded border border-slate-700 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
        >
          Raiz
        </button>
        {prefixo && <span className="font-mono text-emerald-300">/ {prefixo}</span>}
      </nav>

      {erro && (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/60 p-3 text-sm text-rose-200"
        >
          {erro}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 className="text-xs font-semibold uppercase text-slate-400">
            Objetos em {bucket}
          </h3>
          <ul className="space-y-1">
            {itens.map((item) => (
              <li key={item.chave}>
                <button
                  type="button"
                  onClick={() => void aoAbrirObjeto(item)}
                  className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800"
                >
                  <span className="truncate font-mono">
                    {item.eh_pasta ? `📁 ${item.nome}` : `📄 ${item.nome}`}
                  </span>
                  {!item.eh_pasta && (
                    <span className="ml-2 text-slate-500">
                      {formatarBytes(item.tamanho_bytes)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>

          {proximoCursor && (
            <button
              type="button"
              onClick={() => void carregarLista(bucket, prefixo, proximoCursor)}
              className="mt-2 w-full rounded-lg border border-slate-700 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
            >
              Carregar mais
            </button>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 lg:col-span-2">
          {!inspecao && (
            <p className="text-sm text-slate-400">
              Selecione um arquivo `.binarypb`, texto ou binário à esquerda para
              inspecionar seu conteúdo.
            </p>
          )}

          {inspecao?.tipo === "texto" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono text-sm font-semibold text-white">
                  {inspecao.chave}
                </h3>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void navigator.clipboard.writeText(inspecao.conteudo)
                    }
                    className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200"
                  >
                    Copiar conteúdo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      baixarTextoComoArquivo(
                        inspecao.conteudo,
                        inspecao.chave.split("/").pop() ?? "arquivo.txt",
                      )
                    }
                    className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200"
                  >
                    Baixar arquivo
                  </button>
                </div>
              </div>
              <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-200">
                {inspecao.conteudo}
              </pre>
            </div>
          )}

          {inspecao?.tipo === "binario_opaco" && (
            <div className="space-y-3">
              <h3 className="font-mono text-sm font-semibold text-white">
                {inspecao.chave}
              </h3>
              <p className="text-sm text-slate-300">
                Arquivo binário opaco ({formatarBytes(inspecao.bytes.byteLength)}
                ). Não é `.binarypb` nem texto UTF-8.
              </p>
              <button
                type="button"
                onClick={() =>
                  baixarBinario(
                    inspecao.bytes,
                    inspecao.chave.split("/").pop() ?? "arquivo.bin",
                  )
                }
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Baixar binário
              </button>
            </div>
          )}

          {inspecao?.tipo === "binarypb" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">
                    {inspecao.resultado.titulo}
                  </h3>
                  <p className="font-mono text-xs text-slate-400">
                    {inspecao.chave}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void navigator.clipboard.writeText(
                        abaVisao === "json"
                          ? JSON.stringify(inspecao.resultado.dados, null, 2)
                          : inspecao.resultado.yaml,
                      )
                    }
                    className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200"
                  >
                    Copiar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      baixarTextoComoArquivo(
                        inspecao.resultado.yaml,
                        "objeto-decodificado.yaml",
                        "text/yaml;charset=utf-8",
                      )
                    }
                    className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200"
                  >
                    Baixar .yaml
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      baixarTextoComoArquivo(
                        JSON.stringify(inspecao.resultado.dados, null, 2),
                        "objeto-decodificado.json",
                        "application/json;charset=utf-8",
                      )
                    }
                    className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200"
                  >
                    Baixar .json
                  </button>
                </div>
              </div>

              <div role="tablist" className="flex gap-2">
                <button
                  type="button"
                  role="tab"
                  aria-selected={abaVisao === "estruturada"}
                  onClick={() => setAbaVisao("estruturada")}
                  className={`rounded px-3 py-1 text-xs ${
                    abaVisao === "estruturada"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  Visualização Estruturada
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={abaVisao === "yaml"}
                  onClick={() => setAbaVisao("yaml")}
                  className={`rounded px-3 py-1 text-xs ${
                    abaVisao === "yaml"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  YAML Reconstruído
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={abaVisao === "json"}
                  onClick={() => setAbaVisao("json")}
                  className={`rounded px-3 py-1 text-xs ${
                    abaVisao === "json"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  JSON Decodificado
                </button>
              </div>

              {abaVisao === "estruturada" && (
                <dl className="grid gap-3 sm:grid-cols-2">
                  {inspecao.resultado.resumo.detalhes.map((det) => (
                    <div
                      key={det.rotulo}
                      className="rounded-lg bg-slate-950 p-3"
                    >
                      <dt className="text-xs text-slate-400">{det.rotulo}</dt>
                      <dd className="mt-1 font-mono text-sm text-white">
                        {det.valor}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {abaVisao === "yaml" && (
                <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-200">
                  {inspecao.resultado.yaml}
                </pre>
              )}

              {abaVisao === "json" && (
                <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-sky-200">
                  {JSON.stringify(inspecao.resultado.dados, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
