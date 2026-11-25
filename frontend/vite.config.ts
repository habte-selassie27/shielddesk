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
  // The documented setup puts .env.local at the repository root.
  envDir: path.resolve(__dirname, ".."),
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
    strictPort: true,
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes("node_modules/firebase") || id.includes("node_modules/@firebase")) return "firebase";
          return undefined;
        },
      },
    },
  },
});
