// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { describe, expect, it } from "vitest";
import { ClientePainelApiFake } from "./cliente_painel_api_fake.ts";

describe("ClientePainelApiFake", () => {
  it("fornece respostas deterministicas para todas as rotas do BFF e simula erros de dominio", async () => {
    const fake = new ClientePainelApiFake();
    const sessao = await fake.obterSessao("jwt-admin");
    expect(sessao.papel).toBe("admin");

    const contas = await fake.listarContas("jwt-admin");
    expect(contas.contas.length).toBeGreaterThan(0);

    const nova = await fake.salvarConta("jwt-admin", {
      email: "novo@arestaclimb.com",
      papel: "dev",
      croquis_permitidos: [],
    });
    expect(nova.email_normalizado).toBe("novo@arestaclimb.com");

    const rev = await fake.revogarConta("jwt-admin", nova.id);
    expect(rev.revogada).toBe(true);

    // Guarda anti-lockout 409 ao revogar único admin
    const admin = contas.contas.find((c) => c.papel === "admin")!;
    await expect(fake.revogarConta("jwt-admin", admin.id)).rejects.toMatchObject({
      status: 409,
    });

    // Guarda 409 ADMIN_PROTEGIDO ao revogar ou rebaixar administrador protegido
    const protegido = await fake.salvarConta("jwt-admin", {
      email: "fundador@arestaclimb.com",
      papel: "admin",
      croquis_permitidos: [],
    });
    expect(protegido.protegido).toBe(false);
    fake.contas.find((c) => c.id === protegido.id)!.protegido = true;
    await expect(fake.revogarConta("jwt-admin", protegido.id)).rejects.toMatchObject({
      status: 409,
      codigo: "ADMIN_PROTEGIDO",
    });
    await expect(
      fake.salvarConta("jwt-admin", {
        email: "fundador@arestaclimb.com",
        papel: "dev",
        croquis_permitidos: [],
      }),
    ).rejects.toMatchObject({
      status: 409,
      codigo: "ADMIN_PROTEGIDO",
    });

    expect((await fake.obterSaudeBackends("jwt-admin", {})).resumo_alvos.length).toBeGreaterThan(0);
    expect((await fake.obterErrosSentry("jwt-admin", {})).issues_abertas.length).toBeGreaterThan(0);
    expect((await fake.obterAnalyticsPanorama("jwt-admin", {})).escaladores_ativos.valor_atual).toBeGreaterThan(0);
    expect((await fake.obterAnalyticsCroqui("jwt-admin", "br_mg_cipo", {})).croqui_id).toBe("br_mg_cipo");
    expect((await fake.listarFeedbacksCroqui("jwt-admin", "br_mg_cipo")).total_abertos).toBeGreaterThan(0);
    expect((await fake.obterSaudeClima("jwt-admin", {})).fontes).toHaveLength(13);
    expect((await fake.listarEpochsClima("jwt-admin", {})).dias.length).toBeGreaterThan(0);
    expect((await fake.obterEpochAtualClima("jwt-admin", { ponto_id: "br_mg_cipo" })).origem).toBe("r2_dinamico");
    expect((await fake.obterEpochCompactadoClima("jwt-admin", { camada: "hot", chave: "v2/previsoes/ano=2026/mes=12/dia=25/open_meteo_ecmwf_ifs_20261225T000000Z.json.gz" })).byteLength).toBeGreaterThan(0);
    expect((await fake.listarDadosAbertos("jwt-admin", { bucket: "serving" })).itens.length).toBeGreaterThan(0);
    expect((await fake.obterObjetoDadosAbertos("jwt-admin", { bucket: "serving", chave: "v4/indice.binarypb" })).byteLength).toBeGreaterThan(0);
  });
});
