import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({
  base: "./",
  define: {
    "import.meta.env.VITE_CAPO_MULTIUSER": JSON.stringify(mode === "multiuser"),
  },
  build: { outDir: mode === "multiuser" ? "dist-v2" : "dist" },
}));
