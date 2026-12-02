import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? "/Mynote/" : "/",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": resolve(rootDir) } },
  server: { host: "0.0.0.0", port: 8080, strictPort: true, allowedHosts: true },
});
