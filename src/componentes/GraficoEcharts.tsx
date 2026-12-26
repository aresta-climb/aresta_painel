// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

/**
 * Wrapper React para Apache ECharts usando `echarts/core` e `SVGRenderer`,
 * renderizando SVG vetorial nítido no navegador e testável de forma real em jsdom.
 */

import { BarChart, LineChart, PieChart } from "echarts/charts";
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import type { EChartsCoreOption } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  SVGRenderer,
]);

export interface PropsGraficoEcharts {
  titulo: string;
  opcao: EChartsCoreOption;
  alturaPx?: number;
  classeCss?: string;
}

/** Renderiza uma visualização ECharts em SVG com acessibilidade (`role="img"`). */
export function GraficoEcharts({
  titulo,
  opcao,
  alturaPx = 280,
  classeCss = "",
}: PropsGraficoEcharts) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const elemento = containerRef.current!;
    const instancia = echarts.init(elemento, undefined, {
      renderer: "svg",
      width: elemento.clientWidth || 640,
      height: alturaPx,
    });
    instancia.setOption(opcao, true);
    return () => {
      instancia.dispose();
    };
  }, [opcao, alturaPx]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={titulo}
      style={{ height: `${alturaPx}px` }}
      className={`w-full overflow-x-auto ${classeCss}`.trim()}
    />
  );
}
