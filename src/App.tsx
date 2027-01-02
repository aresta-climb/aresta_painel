// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Componente raiz da SPA `aresta_painel` implementando a máquina de estados
 * Fail-Closed (carregando, não autenticado, erro de sessão, acesso restrito e
 * autorizado com escopo estrito por papel RBAC).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { RespostaSessaoPainel } from "../aresta_api/openapi/generated/ts/painel.ts";
import { LimiteErroPainel } from "./componentes/LimiteErroPainel.tsx";
import { PaginaClimaObservabilidade } from "./paginas/PaginaClimaObservabilidade.tsx";
import { PaginaDadosAbertos } from "./paginas/PaginaDadosAbertos.tsx";
import { PaginaDetalhesCroqui } from "./paginas/PaginaDetalhesCroqui.tsx";
import { PaginaErrosSentry } from "./paginas/PaginaErrosSentry.tsx";
import { PaginaGestaoContas } from "./paginas/PaginaGestaoContas.tsx";
import { PaginaPanorama } from "./paginas/PaginaPanorama.tsx";
import { PaginaSaudeBackends } from "./paginas/PaginaSaudeBackends.tsx";
import { TelaAcessoRestrito } from "./paginas/TelaAcessoRestrito.tsx";
import { TelaLogin } from "./paginas/TelaLogin.tsx";
import type {
  InterfaceAutenticacaoSupabase,
  SessaoAuthPainel,
} from "./servicos/autenticacao_supabase.ts";
import type { InterfaceClientePainelApi } from "./servicos/cliente_painel_api.ts";
import type { InterfaceRelatorSentryPainel } from "./servicos/telemetria_sentry.ts";

export interface PropsApp {
  autenticacao: InterfaceAutenticacaoSupabase;
  api: InterfaceClientePainelApi;
  relatorSentry?: InterfaceRelatorSentryPainel;
}

type AbaPainel =
  | "panorama"
  | "croqui"
  | "backends"
  | "sentry"
  | "clima"
  | "dados"
  | "contas";

type EstadoSessaoApp =
  | { fase: "carregando" }
  | { fase: "nao_autenticado" }
  | { fase: "erro_sessao"; mensagem: string; sessaoAuth: SessaoAuthPainel }
  | { fase: "acesso_restrito"; email: string | null }
  | { fase: "autorizado"; token: string; sessao: RespostaSessaoPainel };

const ABAS_POR_PAPEL: Readonly<
  Record<
    "admin" | "dev" | "autor_croqui",
    Array<{ id: AbaPainel; rotulo: string }>
  >
> = {
  admin: [
    { id: "panorama", rotulo: "Panorama" },
    { id: "croqui", rotulo: "Croquis" },
    { id: "backends", rotulo: "Backends" },
    { id: "sentry", rotulo: "Erros Sentry" },
    { id: "clima", rotulo: "Clima" },
    { id: "dados", rotulo: "Dados Abertos" },
    { id: "contas", rotulo: "Contas" },
  ],
  dev: [
    { id: "panorama", rotulo: "Panorama" },
    { id: "croqui", rotulo: "Croquis" },
    { id: "backends", rotulo: "Backends" },
    { id: "sentry", rotulo: "Erros Sentry" },
    { id: "clima", rotulo: "Clima" },
    { id: "dados", rotulo: "Dados Abertos" },
  ],
  autor_croqui: [{ id: "croqui", rotulo: "Croquis" }],
};

const TODAS_ABAS = new Set<AbaPainel>([
  "panorama",
  "croqui",
  "backends",
  "sentry",
  "clima",
  "dados",
  "contas",
]);

function lerAbaDoHash(): AbaPainel | null {
  const bruto = globalThis.location.hash.replace(/^#/, "").trim();
  return TODAS_ABAS.has(bruto as AbaPainel) ? (bruto as AbaPainel) : null;
}

function resolverAbaPermitida(
  papel: "admin" | "dev" | "autor_croqui",
  candidata: AbaPainel | null,
): AbaPainel {
  const permitidas = ABAS_POR_PAPEL[papel];
  if (candidata && permitidas.some((aba) => aba.id === candidata)) {
    return candidata;
  }
  return permitidas[0].id;
}

/** Aplicação raiz protegida por `LimiteErroPainel`, Supabase Auth e RBAC Fail-Closed. */
export function App({ autenticacao, api, relatorSentry }: PropsApp) {
  const [estado, setEstado] = useState<EstadoSessaoApp>({ fase: "carregando" });
  const [abaAtiva, setAbaAtiva] = useState<AbaPainel>(
    () => lerAbaDoHash() ?? "panorama",
  );
  const [croquiSelecionado, setCroquiSelecionado] = useState<string | undefined>(
    undefined,
  );
  const estadoRef = useRef<EstadoSessaoApp>(estado);
  const abaAtivaRef = useRef<AbaPainel>(abaAtiva);

  const atualizarEstado = useCallback((proximo: EstadoSessaoApp) => {
    estadoRef.current = proximo;
    setEstado(proximo);
  }, []);

  const selecionarAba = useCallback((aba: AbaPainel) => {
    abaAtivaRef.current = aba;
    setAbaAtiva(aba);
    globalThis.history.replaceState(null, "", `#${aba}`);
  }, []);

  const validarSessaoNoBff = useCallback(
    async (sessaoAuth: SessaoAuthPainel | null) => {
      if (!sessaoAuth) {
        atualizarEstado({ fase: "nao_autenticado" });
        return;
      }

      const atual = estadoRef.current;
      const jaAutorizado = atual.fase === "autorizado";
      // Retorno de foco à aba do navegador reemite o mesmo access_token via Supabase Auth:
      // ignora em no-op para jamais desmontar páginas ou perder filtros/estado local.
      if (jaAutorizado && atual.token === sessaoAuth.tokenAcesso) {
        return;
      }

      if (!jaAutorizado) {
        atualizarEstado({ fase: "carregando" });
      }
      try {
        const sessao = await api.obterSessao(sessaoAuth.tokenAcesso);
        if (!sessao.autorizado || !sessao.papel) {
          atualizarEstado({
            fase: "acesso_restrito",
            email: sessao.email ?? sessaoAuth.email,
          });
          return;
        }
        const mesmoUsuario = jaAutorizado && atual.sessao.email === sessao.email;
        const abaCandidata = mesmoUsuario
          ? abaAtivaRef.current
          : !jaAutorizado
            ? lerAbaDoHash()
            : null;
        const proximaAba = resolverAbaPermitida(sessao.papel, abaCandidata);
        atualizarEstado({
          fase: "autorizado",
          token: sessaoAuth.tokenAcesso,
          sessao,
        });
        selecionarAba(proximaAba);
      } catch (falha) {
        atualizarEstado({
          fase: "erro_sessao",
          mensagem: (falha as Error).message,
          sessaoAuth,
        });
      }
    },
    [api, atualizarEstado, selecionarAba],
  );

  useEffect(() => {
    let ativo = true;
    void autenticacao
      .obterSessaoAtual()
      .then((sessaoAuth) => {
        if (ativo) void validarSessaoNoBff(sessaoAuth);
      })
      .catch(() => {
        if (ativo) atualizarEstado({ fase: "nao_autenticado" });
      });

    const cancelar = autenticacao.observarSessao((novaSessao) => {
      if (ativo) void validarSessaoNoBff(novaSessao);
    });
    return () => {
      ativo = false;
      cancelar();
    };
  }, [autenticacao, validarSessaoNoBff, atualizarEstado]);

  const aoSair = useCallback(() => {
    void autenticacao.sair().then(() => {
      globalThis.history.replaceState(
        null,
        "",
        `${globalThis.location.pathname}${globalThis.location.search}`,
      );
      atualizarEstado({ fase: "nao_autenticado" });
    });
  }, [autenticacao, atualizarEstado]);

  return (
    <LimiteErroPainel relatorSentry={relatorSentry}>
      {estado.fase === "carregando" && (
        <main className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
          Validando sessão do Painel Aresta...
        </main>
      )}

      {estado.fase === "nao_autenticado" && (
        <TelaLogin autenticacao={autenticacao} />
      )}

      {estado.fase === "acesso_restrito" && (
        <TelaAcessoRestrito email={estado.email} onSair={aoSair} />
      )}

      {estado.fase === "erro_sessao" && (
        <main className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
          <section className="w-full max-w-md rounded-2xl border border-rose-700 bg-slate-900 p-6">
            <h1 className="text-lg font-bold text-rose-300">
              Não foi possível validar sua sessão
            </h1>
            <div
              role="alert"
              className="mt-3 rounded-lg bg-rose-950/60 p-3 text-sm text-rose-200"
            >
              {estado.mensagem}
            </div>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => void validarSessaoNoBff(estado.sessaoAuth)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={aoSair}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200"
              >
                Sair
              </button>
            </div>
          </section>
        </main>
      )}

      {estado.fase === "autorizado" && estado.sessao.papel && (
        <div className="min-h-screen bg-slate-950 text-slate-100">
          <header className="border-b border-slate-800 bg-slate-900/90">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3">
              <div>
                <h1 className="text-base font-bold text-white">
                  Painel Aresta Climb
                </h1>
                <p className="text-xs text-slate-400">
                  {estado.sessao.email} • papel{" "}
                  <span className="font-mono text-emerald-400">
                    {estado.sessao.papel}
                  </span>
                </p>
              </div>

              <nav className="flex flex-wrap items-center gap-2">
                {ABAS_POR_PAPEL[estado.sessao.papel].map((aba) => (
                  <button
                    key={aba.id}
                    type="button"
                    onClick={() => selecionarAba(aba.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      abaAtiva === aba.id
                        ? "bg-emerald-600 text-white"
                        : "border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {aba.rotulo}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={aoSair}
                  className="rounded-lg border border-rose-800 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-950"
                >
                  Sair
                </button>
              </nav>
            </div>
          </header>

          <main className="mx-auto max-w-7xl px-4 py-6">
            {abaAtiva === "panorama" && estado.sessao.papel !== "autor_croqui" && (
              <PaginaPanorama
                token={estado.token}
                api={api}
                onSelecionarCroqui={(id) => {
                  setCroquiSelecionado(id);
                  selecionarAba("croqui");
                }}
              />
            )}

            {abaAtiva === "croqui" && (
              <PaginaDetalhesCroqui
                token={estado.token}
                api={api}
                papel={estado.sessao.papel}
                croquisPermitidos={estado.sessao.croquis_permitidos}
                croquiInicial={croquiSelecionado}
                relatorSentry={relatorSentry}
              />
            )}

            {abaAtiva === "backends" && estado.sessao.papel !== "autor_croqui" && (
              <PaginaSaudeBackends token={estado.token} api={api} />
            )}

            {abaAtiva === "sentry" && estado.sessao.papel !== "autor_croqui" && (
              <PaginaErrosSentry token={estado.token} api={api} />
            )}

            {abaAtiva === "clima" && estado.sessao.papel !== "autor_croqui" && (
              <PaginaClimaObservabilidade
                token={estado.token}
                api={api}
                relatorSentry={relatorSentry}
              />
            )}

            {abaAtiva === "dados" && estado.sessao.papel !== "autor_croqui" && (
              <PaginaDadosAbertos
                token={estado.token}
                api={api}
                relatorSentry={relatorSentry}
              />
            )}

            {abaAtiva === "contas" && estado.sessao.papel === "admin" && (
              <PaginaGestaoContas
                token={estado.token}
                api={api}
                relatorSentry={relatorSentry}
              />
            )}
          </main>
        </div>
      )}
    </LimiteErroPainel>
  );
}
