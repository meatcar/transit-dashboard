import type {
  DirectionId,
  GlobalStopId,
  Itinerary,
  Route,
} from "../transit-api-client/schema";

export type ItineraryId = `${GlobalStopId}|${DirectionId}`;
export type HiddenItineraries = Record<ItineraryId, true>;

export const FIELD_ITINERARY = "h";

/* identify itineraries by route and direction. */
export function makeItineraryId(
  route: Route,
  itinerary: Itinerary,
): ItineraryId {
  return `${route.global_route_id}|${itinerary.direction_id}`;
}
