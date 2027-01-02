// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Módulo exclusivo do papel `admin` para gestão de contas, papéis RBAC,
 * vínculos de croquis (`autor_croqui`) e visualização da trilha de auditoria.
 */

import { type FormEvent, useCallback, useEffect, useState } from "react";
import type {
  ContaPainel,
  RegistroAuditoriaPainel,
} from "../../aresta_api/openapi/generated/ts/painel.ts";
import { decodificarIndice } from "../../aresta_api/proto/generated/ts/indice.ts";
import {
  ErroHttpPainel,
  type InterfaceClientePainelApi,
} from "../servicos/cliente_painel_api.ts";
import {
  type InterfaceRelatorSentryPainel,
  reportarErroPainel,
} from "../servicos/telemetria_sentry.ts";

export interface PropsPaginaGestaoContas {
  token: string;
  api: InterfaceClientePainelApi;
  relatorSentry?: InterfaceRelatorSentryPainel;
}

interface ItemCatalogoCroqui {
  id: string;
  nome: string;
}

/** Gestão de contas, vínculos de croquis (via catálogo `serving`) e auditoria. */
export function PaginaGestaoContas({
  token,
  api,
  relatorSentry,
}: PropsPaginaGestaoContas) {
  const [contas, setContas] = useState<ContaPainel[]>([]);
  const [auditoria, setAuditoria] = useState<RegistroAuditoriaPainel[]>([]);
  const [catalogoCroquis, setCatalogoCroquis] = useState<ItemCatalogoCroqui[]>(
    [],
  );
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [avisoSucesso, setAvisoSucesso] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<"admin" | "dev" | "autor_croqui">("dev");
  const [croquisTexto, setCroquisTexto] = useState("");

  const recarregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [dadosContas, bytesIndice] = await Promise.all([
        api.listarContas(token),
        api.obterObjetoDadosAbertos(token, {
          bucket: "serving",
          chave: "v4/indice.binarypb",
        }),
      ]);
      setContas(dadosContas.contas);
      setAuditoria(dadosContas.auditoria_recente);
      const indice = decodificarIndice(bytesIndice);
      setCatalogoCroquis(
        indice.croquis.map((c) => ({ id: c.id, nome: c.nome })),
      );
    } catch (falha) {
      if (!(falha instanceof ErroHttpPainel)) {
        reportarErroPainel(falha, { modulo: "gestao_contas" }, relatorSentry);
      }
      setErro((falha as Error).message);
    } finally {
      setCarregando(false);
    }
  }, [api, token, relatorSentry]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  async function aoSalvarConta(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    setErro(null);
    setAvisoSucesso(null);
    const croquisPermitidos =
      papel === "autor_croqui"
        ? croquisTexto
            .split(",")
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
        : [];
    try {
      await api.salvarConta(token, {
        email: email.trim(),
        papel,
        croquis_permitidos: croquisPermitidos,
        ativo: true,
      });
      setEmail("");
      setCroquisTexto("");
      setAvisoSucesso("Conta salva com sucesso.");
      await recarregar();
    } catch (falha) {
      setErro((falha as Error).message);
    }
  }

  async function aoRevogarConta(contaId: string): Promise<void> {
    setErro(null);
    setAvisoSucesso(null);
    try {
      await api.revogarConta(token, contaId);
      setAvisoSucesso("Acesso revogado com sucesso.");
      await recarregar();
    } catch (falha) {
      setErro((falha as Error).message);
    }
  }

  function adicionarCroquiDoCatalogo(croquiId: string): void {
    const atuais = croquisTexto
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (!atuais.includes(croquiId)) {
      setCroquisTexto([...atuais, croquiId].join(", "));
    }
  }

  return (
    <section className="space-y-6">
      <header>
        <h2 className="text-xl font-bold text-white">Gestão de Contas e RBAC</h2>
        <p className="text-sm text-slate-400">
          Cadastre administradores, desenvolvedores e autores de croquis com
          trilha de auditoria imutável.
        </p>
      </header>

      {erro && (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/60 p-3 text-sm text-rose-200"
        >
          {erro}
        </div>
      )}

      {avisoSucesso && (
        <div
          role="status"
          className="rounded-lg border border-emerald-700 bg-emerald-950/60 p-3 text-sm text-emerald-200"
        >
          {avisoSucesso}
        </div>
      )}

      <form
        onSubmit={aoSalvarConta}
        className="grid gap-4 rounded-xl border border-slate-800 bg-slate-900 p-4 md:grid-cols-3"
      >
        <div>
          <label
            htmlFor="campo-email-conta"
            className="block text-xs font-medium text-slate-300"
          >
            E-mail da conta
          </label>
          <input
            id="campo-email-conta"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="autor@arestaclimb.com"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label
            htmlFor="campo-papel-conta"
            className="block text-xs font-medium text-slate-300"
          >
            Papel
          </label>
          <select
            id="campo-papel-conta"
            value={papel}
            onChange={(e) =>
              setPapel(e.target.value as "admin" | "dev" | "autor_croqui")
            }
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="admin">admin</option>
            <option value="dev">dev</option>
            <option value="autor_croqui">autor_croqui</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="campo-croquis-permitidos"
            className="block text-xs font-medium text-slate-300"
          >
            Croquis permitidos
          </label>
          <input
            id="campo-croquis-permitidos"
            type="text"
            value={croquisTexto}
            onChange={(e) => setCroquisTexto(e.target.value)}
            disabled={papel !== "autor_croqui"}
            placeholder="br_mg_cipo, br_rj_urca"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white disabled:opacity-50"
          />
        </div>

        {papel === "autor_croqui" && catalogoCroquis.length > 0 && (
          <div className="md:col-span-3">
            <p className="mb-1 text-xs text-slate-400">
              Catálogo publicado (clique para adicionar):
            </p>
            <div className="flex flex-wrap gap-2">
              {catalogoCroquis.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => adicionarCroquiDoCatalogo(item.id)}
                  className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-slate-200 hover:border-emerald-500"
                >
                  {item.nome} ({item.id})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="md:col-span-3">
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            Salvar conta
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="min-w-full divide-y divide-slate-800 text-left text-sm">
          <thead className="bg-slate-950 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Papel</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Croquis</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-200">
            {carregando ? (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-slate-400">
                  Carregando contas...
                </td>
              </tr>
            ) : (
              contas.map((conta) => (
                <tr key={conta.id}>
                  <td className="px-4 py-3 font-mono text-xs">
                    {conta.email_normalizado}
                  </td>
                  <td className="px-4 py-3">{conta.papel}</td>
                  <td className="px-4 py-3">
                    {conta.ativo ? "Ativa" : "Revogada"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {conta.croquis_permitidos.join(", ") || "—"}
                  </td>
                  <td className="px-4 py-3">
                    {conta.protegido ? (
                      <span className="inline-flex items-center rounded border border-amber-700/70 bg-amber-950/50 px-2.5 py-1 text-xs font-medium text-amber-300">
                        Admin protegido
                      </span>
                    ) : (
                      conta.ativo && (
                        <button
                          type="button"
                          onClick={() => void aoRevogarConta(conta.id)}
                          className="rounded border border-rose-700 px-3 py-1 text-xs text-rose-300 hover:bg-rose-950"
                        >
                          Revogar
                        </button>
                      )
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="text-sm font-semibold text-white">
          Trilha de Auditoria Recente
        </h3>
        <ul className="mt-3 space-y-2 text-xs text-slate-300">
          {auditoria.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-950 px-3 py-2"
            >
              <span className="font-mono text-emerald-300">{item.acao}</span>
              <span>{item.alvo_email}</span>
              <span className="text-slate-500">{item.ocorrido_em}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
