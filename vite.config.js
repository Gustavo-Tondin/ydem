import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

const dir = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: dir("src/editor"),
  plugins: [svelte()],
  clearScreen: false,
  build: { outDir: dir("dist"), emptyOutDir: true },
});
