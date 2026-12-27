// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Formatadores puros em PT-BR e utilitários de data UTC / download local
 * compartilhados entre todos os módulos do Painel Aresta.
 */

const KIB = 1024;
const MIB = KIB * 1024;
const GIB = MIB * 1024;
const TIB = GIB * 1024;

/** Formata inteiros ou decimais no padrão PT-BR, devolvendo "—" quando ausente. */
export function formatarNumeroPtBr(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) {
    return "—";
  }
  return valor.toLocaleString("pt-BR");
}

/** Formata percentual com uma casa decimal em PT-BR. */
export function formatarPercentual(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) {
    return "—";
  }
  return `${valor.toFixed(1).replace(".", ",")}%`;
}

/** Formata variação percentual com sinal explícito (`+`/`-`). */
export function formatarVariacaoPct(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) {
    return "—";
  }
  const sinal = valor > 0 ? "+" : "";
  return `${sinal}${valor.toFixed(1).replace(".", ",")}%`;
}

/** Formata tamanhos em bytes (B, KB, MB, GB, TiB). */
export function formatarBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return "—";
  }
  if (bytes < KIB) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < MIB) {
    return `${(bytes / KIB).toFixed(1).replace(".", ",")} KB`;
  }
  if (bytes < GIB) {
    return `${(bytes / MIB).toFixed(1).replace(".", ",")} MB`;
  }
  if (bytes < TIB) {
    return `${(bytes / GIB).toFixed(2).replace(".", ",")} GB`;
  }
  return `${(bytes / TIB).toFixed(2).replace(".", ",")} TiB`;
}

/** Formata duração em segundos como `45s` ou `3m 35s`. */
export function formatarDuracaoSegundos(
  segundos: number | null | undefined,
): string {
  if (segundos === null || segundos === undefined || !Number.isFinite(segundos)) {
    return "—";
  }
  const total = Math.round(segundos);
  if (total < 60) {
    return `${total}s`;
  }
  const minutos = Math.floor(total / 60);
  const resto = total % 60;
  return `${minutos}m ${resto}s`;
}

/** Formata um `Date` como `YYYY-MM-DD` em UTC. */
export function formatarDataUtc(data: Date): string {
  return data.toISOString().slice(0, 10);
}

/** Calcula o intervalo inclusivo padrão de `dias` dias terminando na data UTC de referência. */
export function calcularIntervaloPadraoUtc(
  dias: number,
  referencia: Date = new Date(),
): { inicio: string; fim: string } {
  const fim = formatarDataUtc(referencia);
  const inicioData = new Date(
    Date.UTC(
      referencia.getUTCFullYear(),
      referencia.getUTCMonth(),
      referencia.getUTCDate() - (dias - 1),
    ),
  );
  return {
    inicio: formatarDataUtc(inicioData),
    fim,
  };
}

/** Valida intervalo UTC (`YYYY-MM-DD`) e limite máximo de dias exigido pelo BFF. */
export function validarJanelaDatasUtc(
  inicio: string,
  fim: string,
  maxDias: number,
): string | null {
  const msInicio = Date.parse(`${inicio}T00:00:00Z`);
  const msFim = Date.parse(`${fim}T00:00:00Z`);
  if (!Number.isFinite(msInicio) || !Number.isFinite(msFim) || msInicio > msFim) {
    return "Período inválido: a data inicial deve ser anterior ou igual à data final.";
  }
  const diasInclusivos = Math.floor((msFim - msInicio) / 86_400_000) + 1;
  if (diasInclusivos > maxDias) {
    return `O intervalo máximo permitido neste módulo é de ${maxDias} dias.`;
  }
  return null;
}

/** Retorna a união ordenada de datas `YYYY-MM-DD` entre múltiplas séries temporais. */
export function unirDatasOrdenadas(
  ...series: Array<Array<{ data: string }>>
): string[] {
  const conjunto = new Set<string>();
  for (const serie of series) {
    for (const ponto of serie) {
      conjunto.add(ponto.data);
    }
  }
  return Array.from(conjunto).sort();
}

/** Dispara download seguro no navegador e revoga imediatamente o ObjectURL temporário. */
export function baixarTextoComoArquivo(
  conteudo: string,
  nomeArquivo: string,
  tipoMime = "text/plain;charset=utf-8",
): void {
  const blob = new Blob([conteudo], { type: tipoMime });
  const url = URL.createObjectURL(blob);
  const ancora = document.createElement("a");
  ancora.href = url;
  ancora.download = nomeArquivo;
  ancora.click();
  URL.revokeObjectURL(url);
}
