import { defineConfig } from "vite";

// Backend-integration build: emit a hashed client islands bundle plus a
// manifest the Hono server reads to inject the correct <script> tag.
// No index.html; the server owns HTML via SSR.
export default defineConfig({
  esbuild: { jsx: "automatic", jsxImportSource: "preact" },
  build: {
    manifest: true,
    outDir: "dist/client",
    emptyOutDir: true,
    rollupOptions: {
      input: { client: "./client.tsx" },
    },
  },
});
