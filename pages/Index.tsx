import { Island } from "../islands/registry.tsx";

export function IndexPage({ gmapsKey }: { gmapsKey: string }) {
  return (
    <section>
      <h2>Find Stops</h2>
      <Island island="Locator" action="/stops" gmapsKey={gmapsKey} />
    </section>
  );
}
