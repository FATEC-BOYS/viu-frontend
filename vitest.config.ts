import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  // O postcss.config é o do Next, com plugin por nome, que o Vite não entende.
  // Teste não olha estilo; só precisa que o CSS Module resolva as classes.
  css: { postcss: { plugins: [] } },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["**/*.test.{ts,tsx}"],
  },
});
