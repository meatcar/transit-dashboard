import type { Itinerary, Route } from "../transit-api-client/schema";

interface RouteLabelProps {
  route: Route;
  itinerary: Itinerary;
}
export function RouteLabel({ route, itinerary }: RouteLabelProps) {
  function routeType(s?: string) {
    switch (s) {
      case "Bus":
        return "🚌";
      case "Subway":
        return "🚇";
      case "Commuter Rail":
        return "🚂";
      case "Streetcar":
        return "🚋";
      default:
        console.warn("unknown route type '", s, "'");
        return "🚀";
    }
  }

  const { route_short_name, route_long_name, route_network_name, mode_name } =
    route;
  const { merged_headsign } = itinerary;
  return (
    <span className="label">
      <strong>{route_short_name}</strong> {route_long_name} {merged_headsign}
      <span className="network">
        {routeType(mode_name)}
        {route_network_name}
      </span>
    </span>
  );
}
