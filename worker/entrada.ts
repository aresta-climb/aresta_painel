// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Edge Worker do Cloudflare Workers Static Assets (`painel.arestaclimb.com`):
 * - Serve `/robots.txt` com `Disallow: /`;
 * - Encaminha as rotas da API do painel e `/health` ao BFF privado `aresta-painel-api`
 *   via Service Binding `PAINEL_API` (sem tráfego público nem CORS);
 * - Anexa cabeçalhos defensivos e anti-indexação às respostas de `ASSETS`.
 */

import {
  ROTA_OBTER_ROBOTS_TXT_PAINEL,
  ROTA_OBTER_SAUDE_PAINEL_API,
  ROTA_OBTER_SESSAO_PAINEL,
} from "../aresta_api/openapi/generated/ts/painel.ts";

export interface ServicoBindingCloudflare {
  fetch(req: Request): Promise<Response>;
}

export interface AmbienteEdgePainel {
  PAINEL_API?: ServicoBindingCloudflare;
  ASSETS?: ServicoBindingCloudflare;
}

const CONTEUDO_ROBOTS_BLOQUEADO = "User-agent: *\nDisallow: /\n";
const PREFIXO_API_PAINEL = ROTA_OBTER_SESSAO_PAINEL.slice(
  0,
  ROTA_OBTER_SESSAO_PAINEL.lastIndexOf("/") + 1,
);

/** Política CSP canônica compatível com React, ECharts SVG, Supabase Auth e Sentry regional. */
export const CSP_PAINEL_ARESTA =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.supabase.co https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

function aplicarCabecalhosDefensivos(cabecalhos: Headers, ehHtml: boolean): void {
  cabecalhos.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  cabecalhos.set("Content-Security-Policy", CSP_PAINEL_ARESTA);
  cabecalhos.set("X-Content-Type-Options", "nosniff");
  cabecalhos.set("Referrer-Policy", "same-origin");
  if (ehHtml) {
    cabecalhos.set("Cache-Control", "no-store");
  }
}

/** Processa uma requisição recebida na borda de `painel.arestaclimb.com`. */
export async function processarRequisicaoEdgePainel(
  req: Request,
  env: AmbienteEdgePainel,
): Promise<Response> {
  const { pathname } = new URL(req.url);

  if (pathname === ROTA_OBTER_ROBOTS_TXT_PAINEL) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return new Response("Método não permitido.", {
        status: 405,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow, noarchive",
          "Cache-Control": "no-store",
        },
      });
    }
    return new Response(req.method === "HEAD" ? null : CONTEUDO_ROBOTS_BLOQUEADO, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }

  if (
    pathname === ROTA_OBTER_SAUDE_PAINEL_API ||
    pathname.startsWith(PREFIXO_API_PAINEL)
  ) {
    if (!env.PAINEL_API) {
      return new Response(
        JSON.stringify({
          codigo: "BINDING_PAINEL_API_AUSENTE",
          erro: "Service Binding PAINEL_API não configurado neste ambiente.",
        }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow, noarchive",
          },
        },
      );
    }
    return await env.PAINEL_API.fetch(req);
  }

  if (!env.ASSETS) {
    return new Response("Binding ASSETS não configurado.", {
      status: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      },
    });
  }

  const respostaAsset = await env.ASSETS.fetch(req);
  const cabecalhos = new Headers(respostaAsset.headers);
  const tipoConteudo = (cabecalhos.get("Content-Type") ?? "").toLowerCase();
  aplicarCabecalhosDefensivos(cabecalhos, tipoConteudo.includes("text/html"));

  return new Response(respostaAsset.body, {
    status: respostaAsset.status,
    statusText: respostaAsset.statusText,
    headers: cabecalhos,
  });
}

export default {
  fetch(req: Request, env: AmbienteEdgePainel): Promise<Response> {
    return processarRequisicaoEdgePainel(req, env);
  },
};
