#!/usr/bin/env node
/**
 * Measures how far each access point is from the river mouth, in miles along
 * the river, and saves it as `riverMile` in the access point's JSON file.
 *
 * The river flow diagram uses `riverMile` to list access points in river
 * order. Latitude is not good enough for that: the river bends, so a point
 * can be farther downstream and farther south at the same time.
 *
 * The river's path comes from OpenStreetMap, so the miles are approximate.
 * Run this after adding an access point:
 *
 *   node scripts/calculate-river-miles.mjs
 *
 * Pass coordinates to measure other places, such as a new gauge for
 * src/_lib/river/system.ts, without changing any file:
 *
 *   node scripts/calculate-river-miles.mjs 35.6286,-120.6843
 */
import { readFileSync, writeFileSync, readdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const accessPointsDir = join(__dirname, "../src/_data/accessPoints");

const OVERPASS = "https://overpass-api.de/api/interpreter";
// Every part of the Salinas River, from above Santa Margarita Lake to the bay
const QUERY = `[out:json][timeout:90];
way["waterway"="river"]["name"="Salinas River"](35.2,-121.9,36.8,-120.2);
out geom;`;

const KM_PER_MILE = 1.609344;

// Haversine formula: distance in miles between two [lon, lat] points
function haversineDistance([lon1, lat1], [lon2, lat2]) {
  const R = 3958.8; // Earth radius in miles
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchRiver() {
  const response = await fetch(
    `${OVERPASS}?data=${encodeURIComponent(QUERY)}`,
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "river-mile-script/1.0",
      },
    },
  );
  if (!response.ok) {
    throw new Error(`OpenStreetMap request failed: ${response.status}`);
  }
  const ways = (await response.json()).elements.filter(
    (element) => element.type === "way" && element.geometry,
  );

  // OpenStreetMap draws the river as many pieces, each running downstream.
  // Join them end to end and keep the longest run: that is the main channel,
  // without the side channels.
  const byFirstNode = new Map(ways.map((way) => [way.nodes[0], way]));
  const lastNodes = new Set(ways.map((way) => way.nodes[way.nodes.length - 1]));
  let river = [];
  for (const start of ways.filter((way) => !lastNodes.has(way.nodes[0]))) {
    const points = [];
    const seen = new Set();
    for (
      let way = start;
      way && !seen.has(way.id);
      way = byFirstNode.get(way.nodes[way.nodes.length - 1])
    ) {
      seen.add(way.id);
      points.push(...way.geometry.map(({ lon, lat }) => [lon, lat]));
    }
    if (points.length > river.length) river = points;
  }
  if (river.length < 2) throw new Error("No river found in OpenStreetMap");
  return river;
}

/** Miles from the top of the line to each of its points. */
function milesAlong(river) {
  const miles = [0];
  for (let i = 1; i < river.length; i++) {
    miles.push(miles[i - 1] + haversineDistance(river[i - 1], river[i]));
  }
  return miles;
}

/**
 * Finds the spot on the river nearest a place. Returns its river mile,
 * counted up from the mouth, and how far the place is from the river.
 */
function locate(river, miles, [lon, lat]) {
  // Close enough to flat over the short distance to the nearest segment
  const scale = Math.cos((lat * Math.PI) / 180);
  const total = miles[miles.length - 1];
  let nearest = { distance: Infinity, fromTop: 0 };
  for (let i = 1; i < river.length; i++) {
    const ax = (river[i - 1][0] - lon) * scale;
    const ay = river[i - 1][1] - lat;
    const dx = (river[i][0] - lon) * scale - ax;
    const dy = river[i][1] - lat - ay;
    const length = dx * dx + dy * dy;
    const t = length
      ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length))
      : 0;
    const distance = Math.hypot(ax + t * dx, ay + t * dy);
    if (distance < nearest.distance) {
      nearest = {
        distance,
        fromTop: miles[i - 1] + t * (miles[i] - miles[i - 1]),
      };
    }
  }
  return {
    riverMile: Math.round((total - nearest.fromTop) * 10) / 10,
    // A degree of latitude is about 111.2 km
    milesFromRiver: (nearest.distance * 111.2) / KM_PER_MILE,
  };
}

const river = await fetchRiver();
const miles = milesAlong(river);

const places = process.argv.slice(2);
if (places.length) {
  for (const place of places) {
    const [lat, lon] = place.split(",").map(Number);
    const { riverMile, milesFromRiver } = locate(river, miles, [lon, lat]);
    console.log(
      `${place}: river mile ${riverMile} (${milesFromRiver.toFixed(2)} miles from the river)`,
    );
  }
} else {
  const files = readdirSync(accessPointsDir).filter((f) => f.endsWith(".json"));
  for (const file of files) {
    const filePath = join(accessPointsDir, file);
    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    const { riverMile, milesFromRiver } = locate(river, miles, [
      data.lon,
      data.lat,
    ]);
    // Change only this one line, so hand-formatted files stay as they are
    const text = readFileSync(filePath, "utf-8");
    const line = `"riverMile": ${riverMile}`;
    writeFileSync(
      filePath,
      "riverMile" in data
        ? text.replace(/"riverMile":\s*-?[\d.]+/, line)
        : text.replace(/\s*}\s*$/, `,\n  ${line}\n}\n`),
    );
    console.log(
      `${file}: river mile ${riverMile}` +
        (milesFromRiver > 0.5
          ? ` (${milesFromRiver.toFixed(2)} miles from the river: check it)`
          : ""),
    );
  }
}
