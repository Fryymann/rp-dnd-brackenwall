"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const directory = __dirname;
const svgFile = path.join(directory, "A-v4-street-atlas.svg");
const dataFile = path.join(directory, "..", "DM-Only", "A-v4-street-atlas.coords.json");
const htmlFile = path.join(directory, "A-v4-interactive-map.html");
const snapshotFile = path.join(directory, "..", "..", "hud", "data", "snapshot.js");
const creaturesFile = path.join(directory, "..", "..", "hud", "data", "creatures.js");

const source = fs.readFileSync(svgFile, "utf8");
const city = JSON.parse(fs.readFileSync(dataFile, "utf8"));
const html = fs.readFileSync(htmlFile, "utf8");
const clippedMap = source.match(/<g clip-path="url\(#frame\)">[\s\S]*?(?=<rect x="24" y="105" width="1288" height="904" rx="13" fill="none")/);
const defs = source.match(/<defs>[\s\S]*?<\/defs>/);
assert(clippedMap && defs, "Could not find the v4 atlas artwork");

// Keep the city drawing and replace the printed legend and pins with viewer controls.
const art = defs[0] + "\n" + clippedMap[0].replace(/    <g aria-label="Public service pins">[^]*?^    <\/g>\r?\n/m, "");
assert(!/<(?:script|foreignObject|image|a)\b|\bon\w+\s*=|\b(?:href|src)\s*=/i.test(art), "Atlas artwork must be self-contained");

const roofs = new Set([...art.matchAll(/<polygon id="(BW-[NS]\d+-[A-Z0-9]+)"/g)].map(match => match[1]));
const streetIds = new Set(city.streets.map(street => street.id));
const segmentIds = new Set(city.street_segments.map(segment => segment.id));
assert.equal(roofs.size, city.buildings.length, "Building count must match the drawing");
for (const building of city.buildings) {
  assert(roofs.has(building.id), "No footprint for " + building.id);
  assert(streetIds.has(building.street_id), "No named street for " + building.id);
  assert(segmentIds.has(building.street_segment), "No route segment for " + building.id);
}

const snapshotText = fs.readFileSync(snapshotFile, "utf8").trim();
const assignment = "window.BW_SNAPSHOT = ";
assert(snapshotText.startsWith(assignment) && snapshotText.endsWith(";"), "Unexpected HUD snapshot format");
const snapshot = JSON.parse(snapshotText.slice(assignment.length, -1));
assert(Array.isArray(snapshot.encounters?.cards), "HUD snapshot is missing Notion encounter cards");
const creaturesText = fs.readFileSync(creaturesFile, "utf8").trim();
const creaturesAssignment = "window.BW_CREATURES = ";
assert(creaturesText.startsWith(creaturesAssignment) && creaturesText.endsWith(";"), "Unexpected bestiary snapshot format");
const bestiary = JSON.parse(creaturesText.slice(creaturesAssignment.length, -1));
assert(Array.isArray(bestiary.creatures) && bestiary.creatures.length &&
  Array.isArray(bestiary.presets?.city) && Array.isArray(bestiary.presets?.wild?.types) &&
  typeof bestiary.attribution === "string", "Incomplete bestiary snapshot");
// Map the named locations in Notion's roaming cards to existing atlas places.
// The gate is a reference point for an encounter outside the city.
const roamingPlaces = new Map([
  ["R1", "BW-B02"],
  ["R2", "BW-B02"],
  ["R3", "BW-N39-L01"],
  ["R4", "BW-N39-L01"],
  ["R5", "BW-B03"],
  ["R6", "BW-B02"],
  ["R10", "BW-G01"]
]);
for (const id of roamingPlaces.values()) {
  assert(roofs.has(id) || city.anchors.some(anchor => anchor.id === id), "Unknown encounter place " + id);
}
const encountersByPlace = new Map();
for (const card of snapshot.encounters.cards) {
  const ids = new Set(card.buildings.map(building => building.buildingId));
  for (const id of ids) {
    if (!roofs.has(id)) {
      console.warn("Encounter " + card.cardId + " has no mapped roof for " + (id || "its unresolved building relation"));
      ids.delete(id);
    }
  }
  if (!card.buildings.length && roamingPlaces.has(card.cardId)) ids.add(roamingPlaces.get(card.cardId));
  for (const id of ids) {
    if (!encountersByPlace.has(id)) encountersByPlace.set(id, []);
    encountersByPlace.get(id).push({ name: card.name, url: card.url, area: card.roll ? card.location : undefined });
  }
}

// Keep only the encounter titles and links needed by the DM atlas.
const atlas = {
  encounterSnapshotAt: snapshot.builtAt,
  encountersByPlace: Object.fromEntries(encountersByPlace),
  scale: city.scale.px_per_unit,
  start: city.walking_routes.origin,
  anchors: city.anchors.map(({ id, name, x, y, route_node }) => ({ id, name, x, y, node: route_node })),
  streets: city.streets.map(({ id, name }) => ({ id, name })),
  nodes: city.street_nodes_px,
  segments: city.street_segments.map(({ id, street_id, from, to, feet }) => ({ id, street: street_id, from, to, feet })),
  buildings: city.buildings.map(({ id, name, use, street_id, street_segment, entrance_px, map_pin, dm_name, dm_marker }) => ({
    id, name: dm_name ?? name, use, street: street_id, segment: street_segment, door: entrance_px,
    marker: Boolean(map_pin || dm_marker)
  }))
};

function serializeAtlas(data) {
  const lines = Object.entries(data).map(([key, value]) => {
    const encoded = Array.isArray(value)
      ? "[\n" + value.map(row => "    " + JSON.stringify(row)).join(",\n") + "\n  ]"
      : JSON.stringify(value);
    return "  " + JSON.stringify(key) + ": " + encoded;
  });
  return ("{\n" + lines.join(",\n") + "\n}").replaceAll("<", "\\u003c");
}

function embed(document, label, contents) {
  const start = "<!-- BEGIN ATLAS " + label + " -->";
  const end = "<!-- END ATLAS " + label + " -->";
  const first = document.indexOf(start);
  const last = document.indexOf(end);
  assert(first >= 0 && last > first, "Missing atlas " + label + " markers");
  return document.slice(0, first + start.length) + "\n" + contents.trim() + "\n" + document.slice(last);
}

const output = embed(embed(embed(html, "ART", art), "DATA", serializeAtlas(atlas)), "BESTIARY", serializeAtlas(bestiary));
if (output !== html) fs.writeFileSync(htmlFile, output, "utf8");
console.log(`Embedded ${atlas.buildings.length} addresses, ${atlas.streets.length} streets, and ${bestiary.creatures.length} creatures.`);

