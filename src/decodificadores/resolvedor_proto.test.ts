// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { FonteMidia_Enum } from "../../aresta_api/proto/generated/ts/beta.ts";
import {
  CategoriaFeicaoOsm_Enum,
  codificarCroqui,
  GrauBoulder_GrauBoulder,
  GrauExposicao_GrauExposicao,
  GrauVia_GrauVia,
  LinhaTrajeto_EstiloTraco,
  NoTrajeto_TipoNo,
  TipoParede_TipoParede,
} from "../../aresta_api/proto/generated/ts/croqui.ts";
import {
  CategoriaAlertaComunidade_Enum,
  codificarComunidadePico,
  codificarIndiceDinamico,
  codificarPrevisaoPicoDetalhada,
  NivelAlertaInmet_Enum,
  StatusMedicaoChuvaDinamico_Enum,
  StatusSaudeFonteDinamica_Enum,
  TipoArtefatoDinamico_Enum,
  TipoAscensaoComunidade_Enum,
} from "../../aresta_api/proto/generated/ts/dinamico.ts";
import { codificarIndice } from "../../aresta_api/proto/generated/ts/indice.ts";
import { codificarArquivosServing } from "../../aresta_api/proto/generated/ts/serving.ts";
import {
  codificarPacoteTraducaoCroqui,
  OrigemTraducaoPacote_Enum,
} from "../../aresta_api/proto/generated/ts/traducao_croqui.ts";
import {
  classificarObjetoDadosAbertos,
  decodificarObjetoDadosAbertos,
  mapearEnumPrimeiroVence,
} from "./resolvedor_proto.ts";

describe("resolvedor_proto", () => {
  it("aplica first-wins ao inverter enums com aliases (ex.: GrauVia BR_7A vs US_5_11A)", () => {
    const mapaGrau = mapearEnumPrimeiroVence(GrauVia_GrauVia);
    expect(mapaGrau.get(14)).toBe("BR_7A");
    expect(mapaGrau.get(10)).toBe("BR_5");
  });

  it("classifica corretamente arquivos .binarypb reais, texto (LICENCA/YAML/JSON) e binarios opacos (.webp/.db)", () => {
    expect(
      classificarObjetoDadosAbertos("serving", "v4/indice.binarypb"),
    ).toBe("binarypb");
    expect(
      classificarObjetoDadosAbertos("serving", "v4/br_mg_cipo/compilado.binarypb"),
    ).toBe("binarypb");
    expect(classificarObjetoDadosAbertos("serving", "LICENCA.txt")).toBe("texto");
    expect(
      classificarObjetoDadosAbertos("dinamico", "v1/picos/br_mg_cipo/comunidade.yaml"),
    ).toBe("texto");
    expect(classificarObjetoDadosAbertos("serving", "v4/catalogo.db")).toBe(
      "binario_opaco",
    );
    expect(classificarObjetoDadosAbertos("serving", "v4/img/foto.webp")).toBe(
      "binario_opaco",
    );
  });

  it("decodifica todos os 7 contratos .binarypb reais resolvendo enums por contexto sem colisoes entre schemas", () => {
    // 1) serving: v4/indice.binarypb
    const bIndice = codificarIndice({
      versao_catalogo: "2026-12-26",
      croquis: [
        {
          id: "br_mg_cipo",
          croqui_uid: "uid-1",
          nome: "Serra do Cipó",
          cidade: "Santana do Riacho",
          estado: "MG",
          caminho_relativo: "v4/br_mg_cipo/compilado.binarypb",
          checksum_sha256_croqui: "aaa",
          checksum_sha256_thumbnail: "bbb",
        },
      ],
    });
    const dIndice = decodificarObjetoDadosAbertos(
      "serving",
      "v4/indice.binarypb",
      bIndice,
    );
    expect(dIndice.tipo).toBe("indice_serving");
    expect(dIndice.resumo.itens).toBe(1);
    expect(dIndice.yaml).toContain("Serra do Cipó");

    // 2) serving: v4/{croqui_id}/compilado.binarypb com ViaEsportiva, Boulder, NoTrajeto, FeicaoLinearCompacta e MidiaBeta
    const bCroqui = codificarCroqui({
      uid: "uid-1",
      id: "br_mg_cipo",
      nome: "Serra do Cipó",
      cidade: "Santana do Riacho",
      estado: "MG",
      resumo: "Calcário clássico",
      url_google_maps: "",
      caminho_thumbnail: "",
      creditos: ["Renato"],
      publicar_croqui: true,
      idioma_original: "pt-BR",
      mapa_navegacao: {
        conteudo: {
          trechos: [],
          estacionamentos: [],
          destinos: [],
          marcos: [],
          base_vetorial: {
            conteudo: {
              versao: 1,
              feicoes_lineares: [
                {
                  categoria: CategoriaFeicaoOsm_Enum.HIDROGRAFIA,
                  nome: "Rio Cipó",
                  lat_inicial_e7: -193000000,
                  lon_inicial_e7: -436000000,
                  deltas_lat_lon_e7: [],
                },
              ],
              poligonos: [],
              curvas_nivel: [],
            },
          },
        },
      },
      setores_ou_grupos: [
        {
          setor: {
            conteudo: {
              uid: "s-1",
              nome: "Gruta",
              caminho_imagem_capa: "",
              descricao: "",
              sinal_de_celular: true,
              amigavel_a_criancas: false,
              amigavel_a_bebes: false,
              mapas: [
                {
                  caminho_imagem_mapa: "m.webp",
                  largura_mapa: 100,
                  altura_mapa: 100,
                  pontos_de_interesse: [
                    {
                      uid: "p-1",
                      id: "1",
                      label: "1",
                      rotulo: "1",
                      texto_visivel: "1",
                      tamanho_fonte: 12,
                      cor: "#fff",
                      preenchido: false,
                      linha: {
                        estilo: LinhaTrajeto_EstiloTraco.TRACEJADO,
                        espessura: 2,
                        conteudo: {
                          nos: [
                            {
                              x: 10,
                              y: 20,
                              tipo: NoTrajeto_TipoNo.TOP_PARADA,
                              rotulo: "P",
                              raio: 4,
                              tamanho_fonte: 10,
                              cor: "#fff",
                            },
                          ],
                        },
                      },
                    },
                  ],
                  referencias: [],
                },
              ],
              escaladas: [
                {
                  uid: "e-via",
                  via_esportiva: {
                    nome: "Clássica",
                    destaque: true,
                    dificuldade: GrauVia_GrauVia.BR_7A,
                    dificuldade_artificial: 0,
                    exposicao: GrauExposicao_GrauExposicao.E2,
                    tipo_parede: TipoParede_TipoParede.NEGATIVO,
                    extensao: 22,
                    quantidade_protecoes_intermediarias: 8,
                    quantidade_protecoes_parada: 2,
                    tipo_ancoragem: "dupla",
                    conquistadores: [],
                    data_abertura: "",
                    data_manutencao: "",
                    descricao: "",
                    url_video_beta: "",
                    chave_pix_manutencao: "",
                  },
                  betas: [
                    {
                      url: "https://youtu.be/abc",
                      fonte: FonteMidia_Enum.YOUTUBE,
                      titulo: "Beta Clássica",
                    },
                  ],
                  mapas: [],
                },
                {
                  uid: "e-boulder",
                  boulder: {
                    nome: "Bloco",
                    destaque: false,
                    dificuldade: GrauBoulder_GrauBoulder.V2,
                    tipo_parede: TipoParede_TipoParede.POSITIVO,
                    conquistadores: [],
                    data_abertura: "",
                    descricao: "",
                    url_video_beta: "",
                    chave_pix_manutencao: "",
                  },
                  betas: [],
                  mapas: [],
                },
              ],
            },
          },
        },
      ],
      nome_associacao: "",
      url_filiacao_associacao: "",
      chave_pix_manutencao: "",
      patrocinadores: [],
      revisado_manualmente: true,
      revisado_bounding_circle: true,
      status_desenho_extraivel: 0,
      arquivos_externos: [],
      ultima_migracao: 1,
      descricao: "",
      picos: [],
      botoes: [],
    });
    const dCroqui = decodificarObjetoDadosAbertos(
      "serving",
      "v4/br_mg_cipo/compilado.binarypb",
      bCroqui,
    );
    expect(dCroqui.tipo).toBe("croqui");
    expect(dCroqui.yaml).toContain("categoria: HIDROGRAFIA");
    expect(dCroqui.yaml).toContain("tipo: TOP_PARADA");
    expect(dCroqui.yaml).toContain("dificuldade: BR_7A");
    expect(dCroqui.yaml).toContain("dificuldade: V2");
    expect(dCroqui.yaml).toContain("fonte: YOUTUBE");
    expect(dCroqui.yaml).not.toContain("categoria: FAUNA");
    expect(dCroqui.yaml).not.toContain("tipo: PREVISAO");

    // 3) serving: v4/{croqui_id}/traducoes/en.binarypb com origem_geral
    const bTrad = codificarPacoteTraducaoCroqui({
      croqui_uid: "uid-1",
      idioma: "en",
      idioma_original: "pt-BR",
      entidades: { e1: { campos: { nome: "Cipo Mountain" } } },
      precomputados: {
        origem_geral: OrigemTraducaoPacote_Enum.MISTA_IA_E_HUMANA,
        contem_traducao_desatualizada: false,
        total_campos_traduzidos: 10,
        total_campos_desatualizados: 0,
      },
    });
    const dTrad = decodificarObjetoDadosAbertos(
      "serving",
      "v4/br_mg_cipo/traducoes/en.binarypb",
      bTrad,
    );
    expect(dTrad.tipo).toBe("traducao_croqui");
    expect(dTrad.yaml).toContain("origem_geral: MISTA_IA_E_HUMANA");

    // 4) serving: v4/arquivos_serving.binarypb
    const bArq = codificarArquivosServing({
      arquivos: [
        { caminho_relativo: "v4/indice.binarypb", checksum_sha256: "abc" },
      ],
    });
    const dArq = decodificarObjetoDadosAbertos(
      "serving",
      "v4/arquivos_serving.binarypb",
      bArq,
    );
    expect(dArq.tipo).toBe("arquivos_serving");
    expect(dArq.resumo.itens).toBe(1);

    // 5) dinamico: v1/indice.binarypb com chuva_24h_por_pico.status (MEDIDO) vs saude_fontes.status (OK) e alerta_inmet_maximo
    const bIndDin = codificarIndiceDinamico({
      gerado_em: "2026-12-26T00:00:00Z",
      bolhas_chuva: [],
      bolhas_incendio: [],
      chuva_24h_por_pico: [
        {
          pico_id: "br_mg_cipo",
          status: StatusMedicaoChuvaDinamico_Enum.MEDIDO,
          mm: 4.5,
          estacao_nome: "Cipó",
          distancia_km: 2,
          leitura_em: "2026-12-26T00:00:00Z",
        },
      ],
      picos_sob_radar: ["br_mg_cipo"],
      saude_fontes: [
        {
          fonte_id: "cemaden",
          status: StatusSaudeFonteDinamica_Enum.OK,
          verificado_em: "2026-12-26T00:00:00Z",
          ultima_coleta_valida_em: "2026-12-26T00:00:00Z",
          detalhe: "",
        },
      ],
      resumos_picos: [
        {
          pico_id: "br_mg_cipo",
          atualizado_em: "2026-12-26T00:00:00Z",
          alerta_inmet_maximo: NivelAlertaInmet_Enum.PERIGO,
          dias_previsao: [],
          arquivos: [
            {
              tipo: TipoArtefatoDinamico_Enum.PREVISAO,
              caminho_relativo: "v1/picos/br_mg_cipo/previsao.binarypb",
              checksum_sha256: "sha",
            },
          ],
        },
      ],
    });
    const dIndDin = decodificarObjetoDadosAbertos(
      "dinamico",
      "v1/indice.binarypb",
      bIndDin,
    );
    expect(dIndDin.tipo).toBe("indice_dinamico");
    expect(dIndDin.yaml).toContain("status: MEDIDO");
    expect(dIndDin.yaml).toContain("status: OK");
    expect(dIndDin.yaml).toContain("alerta_inmet_maximo: PERIGO");
    expect(dIndDin.yaml).toContain("tipo: PREVISAO");

    // 6) dinamico: v1/picos/br_mg_cipo/previsao.binarypb (com NaN e WMO -1 -> null)
    const bPrev = codificarPrevisaoPicoDetalhada({
      pico_id: "br_mg_cipo",
      gerado_em: "2026-12-26T00:00:00Z",
      alertas_inmet: [
        {
          id_aviso: "av-1",
          nivel: NivelAlertaInmet_Enum.PERIGO,
          evento: "Chuvas Intensas",
          inicio_utc: "2026-12-26T00:00:00Z",
          fim_utc: "2026-12-26T12:00:00Z",
          descricao: "Chuva forte",
          riscos: ["Raios"],
        },
      ],
      series: [
        {
          fonte_id: "open_meteo_gfs",
          nome_fonte: "NOAA GFS",
          coletado_em: "2026-12-26T00:00:00Z",
          rodada_modelo_utc: "2026-12-26T00:00:00Z",
          inicio_utc: "2026-12-26T00:00:00Z",
          passo_horas: 1,
          horizonte_horas: 2,
          resolucao_nativa_horas: 1,
          temp_c: [22, Number.NaN],
          ponto_orvalho_c: [],
          umidade_pct: [],
          chuva_mm: [0, 1.2],
          prob_chuva_pct: [],
          vento_kmh: [],
          rajada_kmh: [],
          vento_dir_graus: [],
          radiacao_solar_wm2: [],
          codigo_wmo: [1, -1],
          indice_uv: [],
          indice_uv_ceu_limpo: [],
          neblina_pct: [],
        },
      ],
    });
    const dPrev = decodificarObjetoDadosAbertos(
      "dinamico",
      "v1/picos/br_mg_cipo/previsao.binarypb",
      bPrev,
    );
    expect(dPrev.tipo).toBe("previsao_pico");
    expect(dPrev.yaml).toContain("nivel: PERIGO");
    expect(dPrev.yaml).toContain("codigo_wmo: [1, null]");
    expect(dPrev.yaml).toContain("temp_c: [22, null]");

    // 7) dinamico: v1/picos/br_mg_cipo/comunidade.binarypb
    const bCom = codificarComunidadePico({
      pico_id: "br_mg_cipo",
      gerado_em: "2026-12-26T00:00:00Z",
      escaladas: [
        {
          escalada_uid: "esc-1",
          votos_grau: [
            {
              autor_id_publico: "ana-1",
              grau_sugerido: 14,
              tipo_ascensao: TipoAscensaoComunidade_Enum.A_VISTA,
              criado_em: "2026-12-25T10:00:00Z",
            },
          ],
          comentarios: [],
          alertas_ativos: [
            {
              uid: "a1",
              categoria: CategoriaAlertaComunidade_Enum.FAUNA,
              detalhe: "Abelha",
              autor_id_publico: "ana-1",
              autor_nome_publico: "Ana",
              criado_em: "2026-12-25T10:00:00Z",
              confirmadores_uids: [],
            },
          ],
        },
      ],
    });
    const dCom = decodificarObjetoDadosAbertos(
      "dinamico",
      "v1/picos/br_mg_cipo/comunidade.binarypb",
      bCom,
    );
    expect(dCom.tipo).toBe("comunidade_pico");
    expect(dCom.yaml).toContain("tipo_ascensao: A_VISTA");
    expect(dCom.yaml).toContain("categoria: FAUNA");
  });

  it("lanca erro explicito Fail-Fast para .binarypb com caminho nao reconhecido", () => {
    expect(() =>
      decodificarObjetoDadosAbertos(
        "serving",
        "v4/desconhecido/foo.binarypb",
        new Uint8Array([1, 2]),
      )
    ).toThrow("Padrão .binarypb não reconhecido");
  });
});
