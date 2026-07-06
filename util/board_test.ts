import { expect, test } from "bun:test";
import type { Freshness } from "../transit-api-client/cache.ts";
import type {
  Itinerary,
  Route,
  ScheduleItem,
} from "../transit-api-client/schema";
import { type StopInput, toBoard } from "./board.ts";
import type { ItineraryId } from "./itineraries.ts";

// Fixed reference time: 2024-01-01 12:00:00 UTC.
const NOW_S = Math.floor(Date.UTC(2024, 0, 1, 12, 0, 0) / 1000);
const NOW_MS = NOW_S * 1000;

function item(
  offsetSec: number,
  opts: { realtime?: boolean; cancelled?: boolean } = {},
): ScheduleItem {
  const t = NOW_S + offsetSec;
  return {
    departure_time: t,
    scheduled_departure_time: t,
    is_real_time: opts.realtime ?? false,
    is_cancelled: opts.cancelled ?? false,
  };
}

function itinerary(
  direction_id: number,
  headsign: string,
  schedule_items: ScheduleItem[],
  merged?: string,
): Itinerary {
  return merged
    ? { direction_id, headsign, merged_headsign: merged, schedule_items }
    : { direction_id, headsign, schedule_items };
}

function route(
  short: string,
  routeId: string,
  itineraries: Itinerary[],
  color = "000000",
): Route {
  return {
    global_route_id: routeId,
    route_short_name: short,
    route_long_name: short,
    route_type: 3,
    route_color: color,
    route_text_color: "FFFFFF",
    itineraries,
  };
}

function stop(
  id: string,
  label: string,
  routes: Route[],
  state: Freshness = "fresh",
  ageSeconds: number | null = null,
): StopInput {
  return { id, label, routes, state, ageSeconds };
}

const OPTS = (over: Partial<Parameters<typeof toBoard>[1]> = {}) => ({
  tz: "UTC",
  n: 3,
  hidden: new Set<ItineraryId>(),
  nowMs: NOW_MS,
  ...over,
});

test("groups by itinerary, formats HH:MM in tz, slices to n", () => {
  const r = route("5", "r5", [
    itinerary(
      0,
      "Downtown",
      [item(300), item(1200), item(2100)],
      "N to Downtown",
    ),
  ]);
  const board = toBoard([stop("s1", "Main St", [r])], OPTS({ n: 2 }));

  expect(board.stops.length).toEqual(1);
  expect(board.stops[0].label).toEqual("Main St");
  expect(board.stops[0].rows.length).toEqual(1);
  const row = board.stops[0].rows[0];
  expect(row.route).toEqual("5");
  expect(row.headsign).toEqual("N to Downtown"); // merged preferred
  expect(row.times).toEqual(["12:05", "12:20"]); // sliced to n=2
});

test("excludes hidden itineraries by id", () => {
  const r5 = route("5", "r5", [itinerary(0, "A", [item(300)])]);
  const r18 = route("18", "r18", [itinerary(1, "B", [item(300)])]);
  const board = toBoard(
    [stop("s1", "Main St", [r5, r18])],
    OPTS({ hidden: new Set(["r5|0" as ItineraryId]) }),
  );
  expect(board.stops[0].rows.map((row) => row.route)).toEqual(["18"]);
});

test("drops departed and cancelled items, and empty rows", () => {
  const keep = route("5", "r5", [
    itinerary(0, "A", [
      item(-60), // already departed
      item(300, { cancelled: true }), // cancelled
      item(600), // valid → 12:10
    ]),
  ]);
  const gone = route("9", "r9", [
    itinerary(0, "Z", [item(-120), item(-30, { cancelled: true })]),
  ]);
  const board = toBoard([stop("s1", "Main St", [keep, gone])], OPTS());
  expect(board.stops[0].rows.length).toEqual(1);
  expect(board.stops[0].rows[0].times).toEqual(["12:10"]);
});

test("orders rows by soonest departure, numeric tie-break on route", () => {
  const r5 = route("5", "r5", [itinerary(0, "A", [item(600)])]); // 12:10
  const r2 = route("2", "r2", [itinerary(0, "B", [item(300)])]); // 12:05
  const r10 = route("10", "r10", [itinerary(0, "C", [item(300)])]); // 12:05
  const board = toBoard([stop("s1", "Main St", [r5, r2, r10])], OPTS());
  // 12:05 routes first; tie broken numerically so "2" before "10"; then 12:10.
  expect(board.stops[0].rows.map((row) => row.route)).toEqual(["2", "10", "5"]);
});

test("realtime flag reflects the soonest shown item", () => {
  const r = route("5", "r5", [
    itinerary(0, "A", [item(300, { realtime: true }), item(1200)]),
  ]);
  const board = toBoard([stop("s1", "Main St", [r])], OPTS());
  expect(board.stops[0].rows[0].realtime).toEqual(true);
});

test("tz changes the rendered clock time", () => {
  const r = route("5", "r5", [itinerary(0, "A", [item(600)])]); // 12:10 UTC
  const board = toBoard(
    [stop("s1", "Main St", [r])],
    OPTS({ tz: "America/New_York" }),
  );
  expect(board.stops[0].rows[0].times).toEqual(["07:10"]); // UTC-5 in January
});

test("aggregates freshness across stops", () => {
  const fresh = stop("s1", "A", [
    route("5", "r5", [itinerary(0, "x", [item(300)])]),
  ]);
  const stale = stop(
    "s2",
    "B",
    [route("9", "r9", [itinerary(0, "y", [item(300)])])],
    "stale",
    120,
  );
  const board = toBoard([fresh, stale], OPTS());
  expect(board.stale).toEqual(true);
  expect(board.max_age_seconds).toEqual(120);
  expect(board.generated_at).toEqual(NOW_S);
  expect(board.updated).toEqual("12:00"); // generated_at as HH:MM in tz
});

test("fresh-only board reports not stale and null age", () => {
  const board = toBoard(
    [stop("s1", "A", [route("5", "r5", [itinerary(0, "x", [item(300)])])])],
    OPTS(),
  );
  expect(board.stale).toEqual(false);
  expect(board.max_age_seconds).toEqual(null);
});
