// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom não implementa medição de texto em Canvas 2D usada pelo zrender (ECharts SVGRenderer).
if (typeof HTMLCanvasElement !== "undefined") {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: () => ({
      font: "",
      measureText: (texto: string) => ({ width: texto.length * 7 }),
    }),
  });
}

// jsdom não implementa navegação de download em <a download>; intercepta apenas cliques com atributo download.
if (typeof HTMLAnchorElement !== "undefined") {
  const cliqueOriginal = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.hasAttribute("download")) {
      return;
    }
    cliqueOriginal.call(this);
  };
}

afterEach(() => {
  cleanup();
});
