// Builds segments of data/route.geojson from OSRM's foot profile.
//
// The walk is one start + the shared middle + one ending. Each is a segment in route.geojson, and the
// app joins the chosen start and ending onto the middle. Starts all end at JOIN_START and endings all
// begin at JOIN_END, so every combination is one continuous line.
//
//   node tools/build-route.mjs                  rebuild every segment not fixed by hand
//   node tools/build-route.mjs end:shoreditch   rebuild the named segments
//   node tools/build-route.mjs --force middle   rebuild a hand-fixed segment, losing the fixes
//
// The waypoints are where we actually walk, not the landmarks themselves; extra "via" points keep the
// router on the path we take. A waypoint on a bridge deck, a roundabout island or the far end of a
// footbridge draws an out-and-back spike.

import { readFile, writeFile } from "node:fs/promises";

const OSRM = "https://routing.openstreetmap.de/routed-foot/route/v1/foot";
const FILE = new URL("../data/route.geojson", import.meta.url);

// On the riverside path at the south end of Westminster Bridge, just past the Parliament stop.
const JOIN_START = [51.50064, -0.11993, "join: Westminster Bridge, south end"];
// The north end of Tower Bridge, just past the Tower of London stop.
const JOIN_END = [51.50672, -0.07463, "join: Tower Bridge, north end"];

// [lat, lng, label]. handFixed segments were edited after routing, so a plain rebuild skips them.
const SEGMENTS = {
  "start:vauxhall": {
    handFixed: true,
    points: [
      [51.48566, -0.12482, "Vauxhall station"],
      [51.4872, -0.1232, "via: Albert Embankment by SIS"],
      [51.4905, -0.1225, "via: Albert Embankment riverside"],
      [51.495, -0.1212, "via: Lambeth Bridge south end"],
      [51.499, -0.1203, "Covid Memorial Wall"],
      JOIN_START,
    ],
  },
  "start:green-park": {
    points: [
      [51.5067, -0.1427, "Green Park station"],
      [51.50363, -0.14215, "via: the Broad Walk to Canada Gate"],
      [51.50155, -0.14125, "Buckingham Palace, at the railings"],
      [51.5026, -0.13536, "Blue Bridge, north end"],
      [51.5036, -0.1312, "via: north lakeside path"],
      [51.5064, -0.1283, "via: Admiralty Arch"],
      [51.5078, -0.1281, "Trafalgar Square"],
      [51.5058, -0.1267, "via: Whitehall"],
      [51.50335, -0.12655, "Downing Street gates"],
      [51.5008, -0.1222, "via: Westminster Bridge"],
      JOIN_START,
    ],
  },
  middle: {
    handFixed: true,
    points: [
      JOIN_START,
      [51.5032, -0.1197, "London Eye"],
      [51.5055, -0.1185, "via: Hungerford Bridge"],
      [51.507, -0.1163, "Southbank Centre"],
      [51.5082, -0.108, "via: Oxo Tower wharf"],
      [51.5085, -0.104, "via: Blackfriars Bridge underpass"],
      [51.5083, -0.097, "Shakespeare's Globe"],
      [51.5071, -0.0905, "Golden Hinde"],
      [51.506, -0.09, "Southwark Cathedral"],
      [51.5054, -0.0907, "Borough Market"],
      [51.5066, -0.0866, "via: Queen's Walk under London Bridge"],
      [51.5059, -0.0838, "Hay's Galleria"],
      [51.5058, -0.0812, "HMS Belfast"],
      [51.5048, -0.0785, "Potters Fields"],
      [51.5055, -0.0754, "Tower Bridge"],
      JOIN_END,
    ],
  },
  "end:docks": {
    handFixed: true,
    points: [JOIN_END, [51.5066, -0.0726, "St Katharine Docks"], [51.50675, -0.07022, "Dickens Inn"]],
  },
  "end:shoreditch": {
    points: [
      JOIN_END,
      [51.5085, -0.0741, "via: Tower Bridge Approach"],
      [51.5115, -0.0754, "via: Minories"],
      [51.516, -0.0762, "via: Middlesex Street (Petticoat Lane)"],
      [51.5196, -0.0754, "Old Spitalfields Market"],
      [51.51927, -0.0733, "via: Fournier Street"],
      [51.5193, -0.0719, "Brick Lane, by the mosque"],
      [51.5225, -0.0717, "via: Brick Lane, Truman Brewery"],
      [51.5245, -0.0717, "Beigel Bake"],
      [51.5245, -0.0745, "via: Redchurch Street"],
      [51.5243, -0.0769, "Shoreditch, Redchurch Street corner"],
    ],
  },
  detour: {
    handFixed: true,
    points: [
      [51.5032, -0.1197, "London Eye"],
      [51.50135, -0.11474, "Leake Street"],
    ],
  },
};

async function route(points) {
  const coords = points.map(([lat, lng]) => `${lng},${lat}`).join(";");
  const url = `${OSRM}/${coords}?overview=full&geometries=geojson&continue_straight=true`;
  const res = await fetch(url, { headers: { "User-Agent": "the-walk-guide/1.0 (personal static site)" } });
  if (!res.ok) throw new Error(`OSRM ${res.status}: ${await res.text()}`);
  const body = await res.json();
  if (body.code !== "Ok") throw new Error(`OSRM ${body.code}: ${body.message}`);
  const [r] = body.routes;
  const coordinates = r.geometry.coordinates.map(([lng, lat]) => [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5]);
  // OSRM snaps each end to the nearest path. Pin the ends to the join points exactly so segments meet.
  const pin = (i, [lat, lng, label]) => label?.startsWith("join:") && (coordinates[i] = [lng, lat]);
  pin(0, points[0]);
  pin(coordinates.length - 1, points.at(-1));
  return { coordinates, distance: Math.round(r.distance) };
}

const args = process.argv.slice(2);
const force = args.includes("--force");
const named = args.filter((a) => a !== "--force");
for (const id of named) if (!SEGMENTS[id]) throw new Error(`No segment "${id}". Segments: ${Object.keys(SEGMENTS).join(", ")}`);
const ids = named.length ? named : Object.keys(SEGMENTS).filter((id) => !SEGMENTS[id].handFixed);

const geo = JSON.parse(await readFile(FILE, "utf8"));
for (const id of ids) {
  if (SEGMENTS[id].handFixed && !force) {
    console.log(`${id}: fixed by hand, skipped. Pass --force to rebuild it anyway.`);
    continue;
  }
  const { coordinates, distance } = await route(SEGMENTS[id].points);
  const feature = { type: "Feature", properties: { id, distance }, geometry: { type: "LineString", coordinates } };
  const at = geo.features.findIndex((f) => f.properties.id === id);
  if (at >= 0) geo.features[at] = feature;
  else geo.features.push(feature);
  console.log(`${id}: ${distance} m, ${coordinates.length} points`);
}
await writeFile(FILE, JSON.stringify(geo) + "\n");
