// SPDX-FileCopyrightText: Copyright (C) 2026 Aresta Climb Contributors
// SPDX-License-Identifier: MPL-2.0

import { sentryVitePlugin } from "@sentry/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const tokenSentry = process.env.SENTRY_AUTH_TOKEN?.trim() ?? "";
const enviarSourceMapsSentry = tokenSentry.length > 0;

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    ...(enviarSourceMapsSentry
      ? [
        sentryVitePlugin({
          authToken: tokenSentry,
          org: process.env.SENTRY_ORG?.trim() || "aresta-climb",
          project: process.env.SENTRY_PROJECT?.trim() || "aresta-painel",
          sourcemaps: {
            filesToDeleteAfterUpload: ["./dist/**/*.map"],
          },
        }),
      ]
      : []),
  ],
  build: {
    outDir: "dist",
    sourcemap: enviarSourceMapsSentry ? "hidden" : false,
    rollupOptions: {
      output: {
        manualChunks: {
          echarts: ["echarts/core", "echarts/charts", "echarts/components", "echarts/renderers"],
          supabase: ["@supabase/supabase-js"],
        },
      },
    },
  },
});
