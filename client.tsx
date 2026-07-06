import { hydrate } from "preact";
import { ISLANDS, type IslandName } from "./islands/registry.tsx";

// Client entry (Vite build input). Hydrates every server-rendered island
// marker in place, reusing the SSR DOM and its JSON-serialized props.
for (const el of document.querySelectorAll<HTMLElement>("[data-island]")) {
  const name = el.dataset.island as IslandName;
  const Component = ISLANDS[name];
  if (!Component) continue;
  const props = JSON.parse(el.dataset.props || "{}");
  // biome-ignore lint/suspicious/noExplicitAny: props are typed at the route call site
  hydrate(<Component {...(props as any)} />, el);
}
