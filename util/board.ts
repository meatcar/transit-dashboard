import type { Freshness } from "../transit-api-client/cache.ts";
import type { Route } from "../transit-api-client/schema";
import { type ItineraryId, makeItineraryId } from "./itineraries.ts";

/** Per-stop input, shaped like the result of `stopDepartures()`. */
export interface StopInput {
  id: string;
  label: string;
  routes: Route[];
  state: Freshness;
  ageSeconds: number | null;
}

export interface BoardOptions {
  /** IANA timezone used to render HH:MM. */
  tz: string;
  /** Max upcoming times to show per route+direction. */
  n: number;
  /** Itinerary ids (route|direction) to omit. */
  hidden: Set<ItineraryId>;
  /** "Now" in epoch milliseconds. */
  nowMs: number;
}

export interface BoardRow {
  itinerary_id: ItineraryId;
  route: string;
  headsign: string;
  color: string;
  /** Upcoming departure clock times, e.g. ["12:05", "12:20"]. */
  times: string[];
  /** Whether the soonest shown departure is real-time. */
  realtime: boolean;
  /** Epoch seconds of the soonest shown departure (ordering only). */
  next_ts: number;
}

export interface BoardStop {
  id: string;
  label: string;
  rows: BoardRow[];
}

export interface Board {
  /** Epoch seconds the board was generated. */
  generated_at: number;
  /** generated_at rendered as HH:MM in `tz`, for the title bar. */
  updated: string;
  /** True when any stop's data was served stale. */
  stale: boolean;
  /** Oldest stop age in seconds, or null when all fresh. */
  max_age_seconds: number | null;
  stops: BoardStop[];
}

function clockFormatter(tz: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** Format an epoch-seconds time as HH:MM, robust to locale separators. */
function hhmm(fmt: Intl.DateTimeFormat, tsSec: number): string {
  const parts = fmt.formatToParts(new Date(tsSec * 1000));
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}

const collator = new Intl.Collator("en", { numeric: true });

/**
 * Transform per-stop departures into a render-ready board.
 *
 * Pure: all time math and formatting happens here so the device template stays
 * trivial. Departed and cancelled items are dropped; rows with nothing upcoming
 * are omitted; rows are ordered by soonest departure.
 */
export function toBoard(stops: StopInput[], opts: BoardOptions): Board {
  const { tz, n, hidden, nowMs } = opts;
  const nowSec = Math.floor(nowMs / 1000);
  const fmt = clockFormatter(tz);

  const boardStops: BoardStop[] = stops.map((s) => {
    const rows: BoardRow[] = [];

    for (const route of s.routes) {
      for (const itinerary of route.itineraries ?? []) {
        const id = makeItineraryId(route, itinerary);
        if (hidden.has(id)) continue;

        const upcoming = itinerary.schedule_items
          .filter((it) => !it.is_cancelled && it.departure_time >= nowSec)
          .sort((a, b) => a.departure_time - b.departure_time)
          .slice(0, n);

        if (upcoming.length === 0) continue;

        rows.push({
          itinerary_id: id,
          route: route.route_short_name,
          headsign: itinerary.merged_headsign ?? itinerary.headsign,
          color: route.route_color,
          times: upcoming.map((it) => hhmm(fmt, it.departure_time)),
          realtime: upcoming[0].is_real_time,
          next_ts: upcoming[0].departure_time,
        });
      }
    }

    rows.sort(
      (a, b) => a.next_ts - b.next_ts || collator.compare(a.route, b.route),
    );

    return { id: s.id, label: s.label, rows };
  });

  const ages = stops
    .map((s) => s.ageSeconds)
    .filter((a): a is number => a !== null);

  return {
    generated_at: nowSec,
    updated: hhmm(fmt, nowSec),
    stale: stops.some((s) => s.state !== "fresh"),
    max_age_seconds: ages.length > 0 ? Math.max(...ages) : null,
    stops: boardStops,
  };
}
