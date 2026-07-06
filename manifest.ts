import { readFileSync } from "node:fs";

// Resolve the hashed client bundle URL from Vite's build manifest. Falls back
// to the raw entry path when no build exists yet (e.g. a fresh dev checkout).
let cached: string | undefined;

export function clientEntry(): string {
  if (cached) return cached;
  try {
    const manifest = JSON.parse(
      readFileSync("dist/client/.vite/manifest.json", "utf8"),
    ) as Record<string, { file: string }>;
    const entry = manifest["client.tsx"] ?? manifest.client;
    cached = `/${entry.file}`;
  } catch {
    cached = "/client.tsx";
  }
  return cached;
}
