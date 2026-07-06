import type { VNode } from "preact";
import { render } from "preact-render-to-string";
import { App } from "./app.tsx";
import { clientEntry } from "./manifest.ts";

// Render a page node inside the HTML shell into a full HTML Response.
export function renderPage(node: VNode, status = 200): Response {
  const html = `<!DOCTYPE html>${render(
    <App clientEntry={clientEntry()}>{node}</App>,
  )}`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
