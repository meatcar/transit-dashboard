import { FreshnessNote } from "../components/Freshness.tsx";
import { Island } from "../islands/registry.tsx";
import type { Freshness } from "../transit-api-client/cache.ts";
import type { Stop } from "../transit-api-client/schema";
import { FIELD_STOPS } from "../util/stops.ts";

export interface StopsPageProps {
  gmapsKey: string;
  lat: string;
  lon: string;
  stops: Stop[];
  max_distance: number | undefined;
  selectedStops: string[];
  state: Freshness;
  ageSeconds: number | null;
}

export function StopsPage(props: StopsPageProps) {
  const {
    gmapsKey,
    lat,
    lon,
    stops,
    max_distance,
    selectedStops,
    state,
    ageSeconds,
  } = props;

  if (!lat || !lon) {
    return (
      <section>
        <h2>Nearby Stops</h2>
        <Island island="Locator" action="/stops" gmapsKey={gmapsKey} />
      </section>
    );
  }

  return (
    <section className="stops">
      <h1>Nearby Stops</h1>
      <FreshnessNote state={state} ageSeconds={ageSeconds} />
      <form>
        <input type="hidden" name="lat" value={lat} />
        <input type="hidden" name="lon" value={lon} />
        <Island
          island="Slider"
          label="Within"
          unit="meters"
          name="max_distance"
          min="0"
          max="5000"
          value={max_distance || 150}
        />
        <button type="submit">🔄️ Refresh stops</button>
        <button type="submit" formaction="/routes">
          🔎 Find routes
        </button>
        <ul>
          {stops.map((stop) => (
            <li key={stop.global_stop_id} className="stop">
              <input
                type="checkbox"
                name={FIELD_STOPS}
                value={stop.global_stop_id}
                checked={selectedStops.includes(stop.global_stop_id)}
              />{" "}
              {stop.stop_name}{" "}
              <small className="stop_id">{stop.global_stop_id}</small>
            </li>
          ))}
        </ul>
      </form>
    </section>
  );
}
