import { type Signal, useSignal } from "@preact/signals";
import { FreshnessNote } from "../components/Freshness.tsx";
import { RouteLabel } from "../components/RouteLabel.tsx";
import { Schedule } from "../components/Schedule.tsx";
import type { Freshness } from "../transit-api-client/cache.ts";
import type { Itinerary, Route } from "../transit-api-client/schema";
import {
  FIELD_ITINERARY,
  type HiddenItineraries,
  makeItineraryId,
} from "../util/itineraries.ts";
import { FIELD_STOPS } from "../util/stops.ts";
import Clock from "./Clock.tsx";
import Toggle from "./Toggle.tsx";

export interface StopData {
  id: string;
  routes: Route[];
  state: Freshness;
  ageSeconds: number | null;
}

export interface RoutesFormProps {
  stops: string[];
  stopData: StopData[];
  hidden: HiddenItineraries;
  url: string;
}

export default function RoutesForm(props: RoutesFormProps) {
  const { stops, stopData, hidden, url } = props;
  const hideMode = useSignal(false);
  const u = new URL(url);
  return (
    <section>
      <form className="routes">
        <h1>
          Nearby Routes
          <Clock />
        </h1>
        {stops.map((s) => (
          <input key={s} type="hidden" name={FIELD_STOPS} value={s} />
        ))}
        <ul>
          {stopData.map(({ id, routes, state, ageSeconds }) =>
            routes.length === 0 ? (
              <li key={id} className="itinerary unavailable">
                <FreshnessNote state={state} ageSeconds={ageSeconds} />
              </li>
            ) : (
              routes.map((route) =>
                route.itineraries?.map((itinerary: Itinerary) => (
                  <ItineraryRow
                    key={`${id}-${route.global_route_id}-${itinerary.direction_id}`}
                    data={{
                      route,
                      itinerary,
                      hideMode,
                      hidden,
                      state,
                      ageSeconds,
                    }}
                  />
                )),
              )
            ),
          )}
        </ul>
        <ItineraryButtons data={{ url: u, hideMode, hidden }} />
      </form>
    </section>
  );
}

interface ItineraryProps {
  route: Route;
  itinerary: Itinerary;
  hidden: HiddenItineraries;
  hideMode: Signal<boolean>;
  state: Freshness;
  ageSeconds: number | null;
}
function ItineraryRow({ data }: { data: ItineraryProps }) {
  const { route, itinerary, hidden, hideMode, state, ageSeconds } = data;
  const { schedule_items } = itinerary;
  const id = makeItineraryId(route, itinerary);
  if (hidden[id]) return null;
  return (
    <li className="itinerary">
      <hr style={`border-color: #${route.route_color};`} />
      <Toggle show={hideMode}>
        <input type="checkbox" name="h" value={id} />{" "}
      </Toggle>
      <RouteLabel route={route} itinerary={itinerary} />
      <FreshnessNote state={state} ageSeconds={ageSeconds} />
      <div className="schedules">
        {schedule_items.map((s) => (
          <Schedule key={s.scheduled_departure_time} schedule={s} />
        ))}
      </div>
    </li>
  );
}

interface ItineraryButtons {
  url: URL;
  hidden: HiddenItineraries;
  hideMode: Signal<boolean>;
}
function ItineraryButtons({ data }: { data: ItineraryButtons }) {
  const { url, hidden, hideMode } = data;
  const hidden_list = Object.keys(hidden);
  const urlWithoutHidden = new URL(url);
  urlWithoutHidden.searchParams.delete(FIELD_ITINERARY);
  return (
    <div class="buttons">
      <hr />
      <Toggle hide={hideMode}>
        {hidden_list.map((id) => (
          <input key={id} type="hidden" name={FIELD_ITINERARY} value={id} />
        ))}
      </Toggle>
      <Toggle show={hideMode}>
        <button type="submit">✅ Hide Checked Routes</button>
      </Toggle>
      <Toggle hide={hideMode}>
        <button type="button" className="toggle-control">
          👻 Hide Routes
        </button>
      </Toggle>
      {hidden_list.length > 0 && (
        <a className="button" href={urlWithoutHidden.toString()}>
          ✴️ Show {hidden_list.length} hidden routes
        </a>
      )}
    </div>
  );
}
