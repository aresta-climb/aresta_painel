// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GraficoEcharts } from "./GraficoEcharts.tsx";

describe("GraficoEcharts", () => {
  it("renderiza grafico real em SVGRenderer com aria-label e desmonta instancia sem erro", () => {
    const { container, unmount } = render(
      <GraficoEcharts
        titulo="Sessões por dia"
        alturaPx={240}
        opcao={{
          xAxis: { type: "category", data: ["2026-12-25", "2026-12-26"] },
          yAxis: { type: "value" },
          series: [{ type: "line", name: "Sessões", data: [10, 20] }],
        }}
      />,
    );

    const img = screen.getByRole("img", { name: "Sessões por dia" });
    expect(img).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
    unmount();
  });
});
