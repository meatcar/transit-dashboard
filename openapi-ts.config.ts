import { defineConfig } from "@hey-api/openapi-ts";

// Types-only generation. The app owns its own cache/rate-limited transport
// (see transit-api-client/cache.ts), so no SDK/client is generated; we only
// need the model types from the Transit OpenAPI schema.
export default defineConfig({
  input: "./transit-api-client/openapi-schema-v3.0.0.json",
  output: {
    path: "./transit-api-client/schema",
    postProcess: [],
  },
  plugins: ["@hey-api/typescript"],
});
