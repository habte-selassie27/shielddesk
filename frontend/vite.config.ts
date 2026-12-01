import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const packageJson = JSON.parse(readFileSync(path.resolve(__dirname, "../package.json"), "utf8")) as {
  dependencies: Record<string, string>;
};

/**
 * Stamp every bundle so a stale tab is obvious: the Diagnostics drawer shows the
 * build it is running, and the deploy shows its own. Without this, a browser
 * holding an old tab keeps reporting bugs that were already fixed.
 */
function resolveBuildId(): string {
  const sha =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ??
    (() => {
      try {
        return execSync("git rev-parse --short HEAD", { cwd: __dirname }).toString().trim();
      } catch {
        return "dev";
      }
    })();
  const stamp = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return `${sha} · ${stamp}`;
}

export default defineConfig({
  root: path.resolve(__dirname, "."),
  // The documented setup puts .env.local at the repository root.
  envDir: path.resolve(__dirname, ".."),
  plugins: [react(), tailwindcss()],
  define: {
    __FIREBASE_SDK_VERSION__: JSON.stringify(packageJson.dependencies.firebase ?? "unknown"),
    __BUILD_ID__: JSON.stringify(resolveBuildId()),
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
