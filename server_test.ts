import { beforeAll, describe, expect, test } from "bun:test";
import type { Hono } from "hono";

// Hermetic in-process HTTP test via Hono's app.request() — no real socket,
// no network. NO_CACHE must be set before importing server.tsx, since
// cache.ts reads it at import time and server.tsx's init() would otherwise
// open a real SQLite cache file.
let app: Hono;
beforeAll(async () => {
  process.env.NO_CACHE = "1";
  process.env.TRANSIT_API_KEY = "";
  process.env.GMAPS_API_KEY = "";
  ({ app } = await import("./server.tsx"));
});

describe("GET /", () => {
  test("renders the index page shell with the Locator island", async () => {
    const res = await app.request("/");
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("<!DOCTYPE html>");
    expect(body).toContain('data-island="Locator"');
    expect(body).toContain('type="module"');
  });
});

describe("GET /stops", () => {
  test("without lat/lon renders the fresh Locator form", async () => {
    const res = await app.request("/stops");
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain('data-island="Locator"');
  });
});

describe("GET /routes", () => {
  test("without stops redirects to /stops", async () => {
    const res = await app.request("/routes");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("/stops");
  });
});

describe("GET /api/board", () => {
  test("without stops returns 400 with an error field", async () => {
    const res = await app.request("/api/board");
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBeDefined();
  });
});

describe("GET /nope", () => {
  test("returns 404", async () => {
    const res = await app.request("/nope");
    expect(res.status).toBe(404);
  });
});

describe("GET /styles.css", () => {
  test("serves the static stylesheet", async () => {
    const res = await app.request("/styles.css");
    expect(res.status).toBe(200);
  });
});
