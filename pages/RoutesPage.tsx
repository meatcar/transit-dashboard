import type { StopData } from "../islands/RoutesForm.tsx";
import { Island } from "../islands/registry.tsx";
import type { HiddenItineraries } from "../util/itineraries.ts";

export interface RoutesPageProps {
  stops: string[];
  stopData: StopData[];
  hidden: HiddenItineraries;
  url: string;
}

export function RoutesPage({ stops, stopData, hidden, url }: RoutesPageProps) {
  return (
    <Island
      island="RoutesForm"
      stops={stops}
      stopData={stopData}
      hidden={hidden}
      url={url}
    />
  );
}
