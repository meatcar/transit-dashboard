import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import type { StopData } from "./islands/RoutesForm.tsx";
import { ErrorPage, NotFoundPage } from "./pages/ErrorPage.tsx";
import { IndexPage } from "./pages/Index.tsx";
import { RoutesPage } from "./pages/RoutesPage.tsx";
import { StopsPage } from "./pages/Stops.tsx";
import { renderPage } from "./render.tsx";
import { init } from "./transit-api-client/api.ts";
import { getStopName } from "./transit-api-client/cache.ts";
import { nearbyStops } from "./transit-api-client/nearbyStops.ts";
import type { GlobalStopId } from "./transit-api-client/schema";
import { stopDepartures } from "./transit-api-client/stopDepartures.ts";
import { type StopInput, toBoard } from "./util/board.ts";
import {
  FIELD_ITINERARY,
  type HiddenItineraries,
  type ItineraryId,
} from "./util/itineraries.ts";
import { FIELD_STOPS } from "./util/stops.ts";

init();

// Shared secret guarding /api/board, since each hit can spend Transit API
// quota. Sent as a request header to keep it out of URL logs.
const BOARD_TOKEN = process.env.BOARD_TOKEN ?? "";
const TOKEN_HEADER = "x-board-token";
const DEFAULT_N = 3;

function parseN(raw: string | null): number {
  const n = raw ? Number.parseInt(raw, 10) : Number.NaN;
  if (Number.isNaN(n)) return DEFAULT_N;
  return Math.min(Math.max(n, 1), 10);
}

export const app = new Hono();

// Static assets: built client bundle, then the hand-authored static/ tree.
// serveStatic falls through to the next handler when no file matches.
app.use("/assets/*", serveStatic({ root: "./dist/client" }));
app.use("/*", serveStatic({ root: "./static" }));

app.get("/", (_c) =>
  renderPage(<IndexPage gmapsKey={process.env.GMAPS_API_KEY ?? ""} />),
);

app.get("/stops", async (c) => {
  const gmapsKey = process.env.GMAPS_API_KEY ?? "";
  const url = new URL(c.req.url);
  const lat = url.searchParams.get("lat") ?? "";
  const lon = url.searchParams.get("lon") ?? "";

  if (!lat || !lon) {
    return renderPage(
      <StopsPage
        gmapsKey={gmapsKey}
        lat={lat}
        lon={lon}
        stops={[]}
        max_distance={undefined}
        selectedStops={[]}
        state="fresh"
        ageSeconds={null}
      />,
    );
  }

  let max_distance: number | undefined;
  if (url.searchParams.has("max_distance")) {
    max_distance = Number.parseInt(
      url.searchParams.get("max_distance") ?? "",
      10,
    );
  }
  const selectedStops = url.searchParams.getAll(FIELD_STOPS);
  const { stops, state, ageSeconds } = await nearbyStops(
    lat,
    lon,
    max_distance,
  );

  return renderPage(
    <StopsPage
      gmapsKey={gmapsKey}
      lat={lat}
      lon={lon}
      stops={stops}
      max_distance={max_distance}
      selectedStops={selectedStops}
      state={state}
      ageSeconds={ageSeconds}
    />,
  );
});

app.get("/routes", async (c) => {
  const url = new URL(c.req.url);
  const stops = url.searchParams.getAll(FIELD_STOPS);
  const hidden_its = url.searchParams.getAll(FIELD_ITINERARY);

  if (stops.length === 0) return c.redirect("/stops", 307);

  const hidden: HiddenItineraries = {};
  for (const id of hidden_its) hidden[id as ItineraryId] = true;

  const stopData: StopData[] = [];
  for (const id of stops) {
    const { route_departures, state, ageSeconds } = await stopDepartures(
      id as GlobalStopId,
    );
    stopData.push({ id, routes: route_departures, state, ageSeconds });
  }

  return renderPage(
    <RoutesPage
      stops={stops}
      stopData={stopData}
      hidden={hidden}
      url={c.req.url}
    />,
  );
});

// Transit board adapter for TRMNL. Honors the same stops/h query contract the
// dashboard UI produces, plus tz (IANA) and n (times per route), returning a
// render-ready JSON board via the cached, quota-gated API client.
app.get("/api/board", async (c) => {
  if (BOARD_TOKEN && c.req.header(TOKEN_HEADER) !== BOARD_TOKEN) {
    return c.text("unauthorized", 401);
  }

  const params = new URL(c.req.url).searchParams;
  const stops = params.getAll(FIELD_STOPS);
  if (stops.length === 0) {
    return c.json({ error: `missing ?${FIELD_STOPS}=` }, 400);
  }
  const hidden = new Set(params.getAll(FIELD_ITINERARY) as ItineraryId[]);
  const tz = params.get("tz") ?? "UTC";
  const n = parseN(params.get("n"));

  const stopData: StopInput[] = [];
  for (const id of stops) {
    const { route_departures, state, ageSeconds } = await stopDepartures(
      id as GlobalStopId,
    );
    stopData.push({
      id,
      label: getStopName(id) ?? id,
      routes: route_departures,
      state,
      ageSeconds,
    });
  }

  const board = toBoard(stopData, { tz, n, hidden, nowMs: Date.now() });
  return c.json(board);
});

app.notFound((_c) => renderPage(<NotFoundPage />, 404));
app.onError((err, _c) => {
  console.error(err);
  return renderPage(<ErrorPage />, 500);
});

export default {
  port: Number(process.env.PORT ?? 8000),
  fetch: app.fetch,
};
