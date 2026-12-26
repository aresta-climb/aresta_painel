// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Resolvedor determinístico client-side para arquivos `.binarypb` dos buckets
 * públicos `aresta-serving` e `aresta-dinamico`, importando exclusivamente os
 * decodificadores oficiais de `aresta_api/proto/generated/ts/` e resolvendo
 * enums de forma estritamente contextualizada por artefato e caminho pai
 * (evitando qualquer colisão entre schemas distintos).
 */

import { FonteMidia_Enum } from "../../aresta_api/proto/generated/ts/beta.ts";
import {
  CategoriaFeicaoOsm_Enum,
  Croqui_StatusDesenhoExtraivel_Enum,
  decodificarCroqui,
  GrauArtificial_GrauArtificial,
  GrauBoulder_GrauBoulder,
  GrauDuracao_GrauDuracao,
  GrauExposicao_GrauExposicao,
  GrauVia_GrauVia,
  LinhaTrajeto_EstiloTraco,
  ModalidadeTrecho_Enum,
  NoTrajeto_TipoNo,
  SentidoTrecho_Enum,
  TipoAcessoVeiculo_Enum,
  TipoMarco_Enum,
  TipoParede_TipoParede,
  ViaMultiplasEnfiadas_TipoViaMultiplasEnfiadas,
} from "../../aresta_api/proto/generated/ts/croqui.ts";
import {
  CategoriaAlertaComunidade_Enum,
  decodificarComunidadePico,
  decodificarIndiceDinamico,
  decodificarPrevisaoPicoDetalhada,
  FonteDeslocamentoChuva_Enum,
  NivelAlertaInmet_Enum,
  StatusMedicaoChuvaDinamico_Enum,
  StatusSaudeFonteDinamica_Enum,
  TipoArtefatoDinamico_Enum,
  TipoAscensaoComunidade_Enum,
} from "../../aresta_api/proto/generated/ts/dinamico.ts";
import { decodificarIndice } from "../../aresta_api/proto/generated/ts/indice.ts";
import { decodificarArquivosServing } from "../../aresta_api/proto/generated/ts/serving.ts";
import {
  decodificarPacoteTraducaoCroqui,
  OrigemTraducaoPacote_Enum,
} from "../../aresta_api/proto/generated/ts/traducao_croqui.ts";
import { serializarParaYamlDeterministico } from "./serializador_yaml.ts";

export type BucketPublicoDados = "serving" | "dinamico";
export type ClasseObjetoDados = "binarypb" | "texto" | "binario_opaco";
export type TipoArtefatoProto =
  | "indice_serving"
  | "croqui"
  | "traducao_croqui"
  | "arquivos_serving"
  | "indice_dinamico"
  | "previsao_pico"
  | "comunidade_pico";

export interface ResultadoDecodificacaoProto {
  tipo: TipoArtefatoProto;
  titulo: string;
  resumo: {
    itens: number;
    detalhes: Array<{ rotulo: string; valor: string }>;
  };
  dados: Record<string, unknown>;
  yaml: string;
}

const EXTENSOES_TEXTO = new Set([".txt", ".yaml", ".yml", ".json", ".md", ".csv"]);

/**
 * Inverte um objeto enum Protobuf aplicando estritamente *first-wins* para preservar
 * o primeiro nome canônico (ex.: `BR_7A: 14` sem ser sobrescrito por `US_5_11A: 14`).
 */
export function mapearEnumPrimeiroVence(
  enumObj: Readonly<Record<string, number>>,
): Map<number, string> {
  const mapa = new Map<number, string>();
  for (const [nome, valor] of Object.entries(enumObj)) {
    if (!mapa.has(valor)) {
      mapa.set(valor, nome);
    }
  }
  return mapa;
}

const MAPA_GRAU_VIA = mapearEnumPrimeiroVence(GrauVia_GrauVia);
const MAPA_GRAU_BOULDER = mapearEnumPrimeiroVence(GrauBoulder_GrauBoulder);
const MAPA_GRAU_ARTIFICIAL = mapearEnumPrimeiroVence(
  GrauArtificial_GrauArtificial,
);
const MAPA_GRAU_EXPOSICAO = mapearEnumPrimeiroVence(
  GrauExposicao_GrauExposicao,
);
const MAPA_GRAU_DURACAO = mapearEnumPrimeiroVence(GrauDuracao_GrauDuracao);
const MAPA_NO_TRAJETO = mapearEnumPrimeiroVence(NoTrajeto_TipoNo);
const MAPA_FEICAO_OSM = mapearEnumPrimeiroVence(CategoriaFeicaoOsm_Enum);
const MAPA_NIVEL_INMET = mapearEnumPrimeiroVence(NivelAlertaInmet_Enum);
const MAPA_FONTE_MIDIA = mapearEnumPrimeiroVence(FonteMidia_Enum);

/**
 * Tabelas de resolução simbólica segregadas por `TipoArtefatoProto` e indexadas
 * prioritariamente por `"pai.campo"` (depois `"campo"` não-ambíguo no mesmo artefato).
 */
const MAPAS_ENUM_POR_ARTEFATO: Readonly<
  Record<TipoArtefatoProto, Readonly<Record<string, Map<number, string>>>>
> = {
  indice_serving: {},
  arquivos_serving: {},
  croqui: {
    status_desenho_extraivel: mapearEnumPrimeiroVence(
      Croqui_StatusDesenhoExtraivel_Enum,
    ),
    modalidade: mapearEnumPrimeiroVence(ModalidadeTrecho_Enum),
    sentido: mapearEnumPrimeiroVence(SentidoTrecho_Enum),
    tipo_veiculo: mapearEnumPrimeiroVence(TipoAcessoVeiculo_Enum),
    "marcos.tipo": mapearEnumPrimeiroVence(TipoMarco_Enum),
    "feicoes_lineares.categoria": MAPA_FEICAO_OSM,
    "poligonos.categoria": MAPA_FEICAO_OSM,
    estilo: mapearEnumPrimeiroVence(LinhaTrajeto_EstiloTraco),
    "nos.tipo": MAPA_NO_TRAJETO,
    "marcadores.tipo": MAPA_NO_TRAJETO,
    "via_esportiva.dificuldade": MAPA_GRAU_VIA,
    "via_movel.dificuldade": MAPA_GRAU_VIA,
    "boulder.dificuldade": MAPA_GRAU_BOULDER,
    dificuldade_media: MAPA_GRAU_VIA,
    dificuldade_maxima: MAPA_GRAU_VIA,
    dificuldade_artificial_em_livre: MAPA_GRAU_VIA,
    dificuldade_artificial: MAPA_GRAU_ARTIFICIAL,
    exposicao: MAPA_GRAU_EXPOSICAO,
    duracao: MAPA_GRAU_DURACAO,
    tipo_via_multiplas_enfiadas: mapearEnumPrimeiroVence(
      ViaMultiplasEnfiadas_TipoViaMultiplasEnfiadas,
    ),
    tipo_parede: mapearEnumPrimeiroVence(TipoParede_TipoParede),
    "betas.fonte": MAPA_FONTE_MIDIA,
    "midia.fonte": MAPA_FONTE_MIDIA,
  },
  traducao_croqui: {
    origem_geral: mapearEnumPrimeiroVence(OrigemTraducaoPacote_Enum),
  },
  indice_dinamico: {
    fonte_deslocamento: mapearEnumPrimeiroVence(FonteDeslocamentoChuva_Enum),
    "chuva_24h_por_pico.status": mapearEnumPrimeiroVence(
      StatusMedicaoChuvaDinamico_Enum,
    ),
    "saude_fontes.status": mapearEnumPrimeiroVence(
      StatusSaudeFonteDinamica_Enum,
    ),
    "arquivos.tipo": mapearEnumPrimeiroVence(TipoArtefatoDinamico_Enum),
    alerta_inmet_maximo: MAPA_NIVEL_INMET,
  },
  previsao_pico: {
    nivel: MAPA_NIVEL_INMET,
  },
  comunidade_pico: {
    tipo_ascensao: mapearEnumPrimeiroVence(TipoAscensaoComunidade_Enum),
    "alertas_ativos.categoria": mapearEnumPrimeiroVence(
      CategoriaAlertaComunidade_Enum,
    ),
  },
};

function normalizarEstruturaParaExibicao(
  tipoArtefato: TipoArtefatoProto,
  valor: unknown,
  chave = "",
  pai = "",
): unknown {
  if (typeof valor === "number") {
    if (!Number.isFinite(valor) || (chave === "codigo_wmo" && valor < 0)) {
      return null;
    }
    const mapaArtefato = MAPAS_ENUM_POR_ARTEFATO[tipoArtefato];
    const mapaEnum = mapaArtefato[`${pai}.${chave}`] ?? mapaArtefato[chave];
    if (mapaEnum?.has(valor)) {
      return mapaEnum.get(valor)!;
    }
    return valor;
  }
  if (Array.isArray(valor)) {
    return valor.map((item) =>
      normalizarEstruturaParaExibicao(tipoArtefato, item, chave, pai),
    );
  }
  if (valor && typeof valor === "object") {
    const saida: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      saida[k] = normalizarEstruturaParaExibicao(tipoArtefato, v, k, chave);
    }
    return saida;
  }
  return valor;
}

/** Classifica um objeto de bucket público em `.binarypb`, texto UTF-8 ou binário opaco. */
export function classificarObjetoDadosAbertos(
  _bucket: BucketPublicoDados,
  chave: string,
): ClasseObjetoDados {
  const minuscula = chave.toLowerCase();
  if (minuscula.endsWith(".binarypb")) return "binarypb";
  const ultimoPonto = minuscula.lastIndexOf(".");
  if (ultimoPonto >= 0 && EXTENSOES_TEXTO.has(minuscula.slice(ultimoPonto))) {
    return "texto";
  }
  return "binario_opaco";
}

/**
 * Decodifica um artefato `.binarypb` 100% no navegador usando `aresta_api/proto/generated/ts/`,
 * produzindo resumo estruturado, objeto JSON normalizado e reconstrução YAML fiel.
 */
export function decodificarObjetoDadosAbertos(
  bucket: BucketPublicoDados,
  chave: string,
  bytes: Uint8Array,
): ResultadoDecodificacaoProto {
  if (bucket === "serving") {
    if (/(?:^|\/)indice\.binarypb$/.test(chave)) {
      const dec = decodificarIndice(bytes);
      const dados = normalizarEstruturaParaExibicao(
        "indice_serving",
        dec,
      ) as Record<string, unknown>;
      return {
        tipo: "indice_serving",
        titulo: `Índice do Catálogo (${dec.versao_catalogo || "sem versão"})`,
        resumo: {
          itens: dec.croquis.length,
          detalhes: [
            { rotulo: "Versão do catálogo", valor: dec.versao_catalogo || "-" },
            { rotulo: "Croquis publicados", valor: String(dec.croquis.length) },
          ],
        },
        dados,
        yaml: serializarParaYamlDeterministico(dados),
      };
    }
    if (/(?:^|\/)compilado\.binarypb$/.test(chave)) {
      const dec = decodificarCroqui(bytes);
      const dados = normalizarEstruturaParaExibicao("croqui", dec) as Record<
        string,
        unknown
      >;
      return {
        tipo: "croqui",
        titulo: `Croqui: ${dec.nome || dec.id}`,
        resumo: {
          itens: dec.setores_ou_grupos.length,
          detalhes: [
            { rotulo: "ID", valor: dec.id || "-" },
            { rotulo: "Localidade", valor: `${dec.cidade} / ${dec.estado}` },
            {
              rotulo: "Setores/Grupos raiz",
              valor: String(dec.setores_ou_grupos.length),
            },
          ],
        },
        dados,
        yaml: serializarParaYamlDeterministico(dados),
      };
    }
    if (/(?:^|\/)traducoes\/[^/]+\.binarypb$/.test(chave)) {
      const dec = decodificarPacoteTraducaoCroqui(bytes);
      const dados = normalizarEstruturaParaExibicao(
        "traducao_croqui",
        dec,
      ) as Record<string, unknown>;
      const totalEntidades = Object.keys(dec.entidades).length;
      return {
        tipo: "traducao_croqui",
        titulo: `Tradução (${dec.idioma}) — ${dec.croqui_uid}`,
        resumo: {
          itens: totalEntidades,
          detalhes: [
            { rotulo: "Idioma", valor: dec.idioma || "-" },
            { rotulo: "Entidades traduzidas", valor: String(totalEntidades) },
          ],
        },
        dados,
        yaml: serializarParaYamlDeterministico(dados),
      };
    }
    if (/(?:^|\/)(?:arquivos_serving|arquivos)\.binarypb$/.test(chave)) {
      const dec = decodificarArquivosServing(bytes);
      const dados = normalizarEstruturaParaExibicao(
        "arquivos_serving",
        dec,
      ) as Record<string, unknown>;
      return {
        tipo: "arquivos_serving",
        titulo: "Manifesto de Arquivos Serving",
        resumo: {
          itens: dec.arquivos.length,
          detalhes: [
            { rotulo: "Arquivos rastreados", valor: String(dec.arquivos.length) },
          ],
        },
        dados,
        yaml: serializarParaYamlDeterministico(dados),
      };
    }
  } else {
    if (/(?:^|\/)indice\.binarypb$/.test(chave)) {
      const dec = decodificarIndiceDinamico(bytes);
      const dados = normalizarEstruturaParaExibicao(
        "indice_dinamico",
        dec,
      ) as Record<string, unknown>;
      return {
        tipo: "indice_dinamico",
        titulo: "Índice Dinâmico Global",
        resumo: {
          itens: dec.resumos_picos.length,
          detalhes: [
            { rotulo: "Gerado em", valor: dec.gerado_em || "-" },
            { rotulo: "Fontes reportadas", valor: String(dec.saude_fontes.length) },
            { rotulo: "Picos sob radar", valor: String(dec.picos_sob_radar.length) },
          ],
        },
        dados,
        yaml: serializarParaYamlDeterministico(dados),
      };
    }
    if (/(?:^|\/)picos\/[^/]+\/previsao\.binarypb$/.test(chave)) {
      const dec = decodificarPrevisaoPicoDetalhada(bytes);
      const dados = normalizarEstruturaParaExibicao(
        "previsao_pico",
        dec,
      ) as Record<string, unknown>;
      return {
        tipo: "previsao_pico",
        titulo: `Previsão Detalhada: ${dec.pico_id}`,
        resumo: {
          itens: dec.series.length,
          detalhes: [
            { rotulo: "Pico", valor: dec.pico_id || "-" },
            { rotulo: "Modelos públicos", valor: String(dec.series.length) },
            { rotulo: "Alertas INMET", valor: String(dec.alertas_inmet.length) },
          ],
        },
        dados,
        yaml: serializarParaYamlDeterministico(dados),
      };
    }
    if (/(?:^|\/)picos\/[^/]+\/comunidade\.binarypb$/.test(chave)) {
      const dec = decodificarComunidadePico(bytes);
      const dados = normalizarEstruturaParaExibicao(
        "comunidade_pico",
        dec,
      ) as Record<string, unknown>;
      return {
        tipo: "comunidade_pico",
        titulo: `Comunidade: ${dec.pico_id}`,
        resumo: {
          itens: dec.escaladas.length,
          detalhes: [
            { rotulo: "Pico", valor: dec.pico_id || "-" },
            {
              rotulo: "Escaladas com interações",
              valor: String(dec.escaladas.length),
            },
          ],
        },
        dados,
        yaml: serializarParaYamlDeterministico(dados),
      };
    }
  }

  throw new Error(
    `Padrão .binarypb não reconhecido para '${bucket}/${chave}'.`,
  );
}
