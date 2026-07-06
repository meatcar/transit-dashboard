import { defineConfig } from "vite";

// Backend-integration build: emit a hashed client islands bundle plus a
// manifest the Hono server reads to inject the correct <script> tag.
// No index.html; the server owns HTML via SSR.
// JSX (automatic runtime, preact source) is configured in tsconfig.json, which
// Vite's transform reads directly — no `esbuild.jsx` here (removed in Vite 8).
export default defineConfig({
  build: {
    manifest: true,
    outDir: "dist/client",
    emptyOutDir: true,
    rollupOptions: {
      input: { client: "./client.tsx" },
    },
  },
});
