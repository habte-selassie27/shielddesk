import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { readFileSync } from "node:fs";

const packageJson = JSON.parse(readFileSync(path.resolve(__dirname, "../package.json"), "utf8")) as {
  dependencies: Record<string, string>;
};

export default defineConfig({
  root: path.resolve(__dirname, "."),
  plugins: [react(), tailwindcss()],
  define: {
    __FIREBASE_SDK_VERSION__: JSON.stringify(packageJson.dependencies.firebase ?? "unknown"),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  server: {
    port: 3000,
  },
});
