import type { ComponentProps, ComponentType } from "preact";
import Locator from "./Locator.tsx";
import RoutesForm from "./RoutesForm.tsx";
import Slider from "./Slider.tsx";

// Registry of hydratable islands, shared by the server (render + tag) and the
// client entry (hydrate). Keys are the island names embedded in the markup.
export const ISLANDS = {
  Locator,
  Slider,
  RoutesForm,
} as const;

export type IslandName = keyof typeof ISLANDS;

// Server-side wrapper: renders the island inside a marker element carrying its
// name and JSON-serialized props. client.tsx reads these to hydrate in place.
export function Island<N extends IslandName>(
  props: { island: N } & ComponentProps<(typeof ISLANDS)[N]>,
) {
  const { island, ...rest } = props;
  const Component = ISLANDS[island] as unknown as ComponentType<
    Record<string, unknown>
  >;
  return (
    <div data-island={island} data-props={JSON.stringify(rest)}>
      <Component {...(rest as Record<string, unknown>)} />
    </div>
  );
}
