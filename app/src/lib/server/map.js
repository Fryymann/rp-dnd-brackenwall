// One map state per running server, configured from the environment.
//   BW_DATA_DIR      where the marker is kept (data/party-location.json)
//   BW_PLAYER_MAP    the one picture players may be shown (default: the unlabeled illustrated city)
//   BW_ATLAS_COORDS  atlas data, read only to list places for Ian's jump box
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FIT, placesFrom, playerView } from '../location.js';
import { openLocation } from './location.js';

let state = null;

export function getMap() {
  if (!state) {
    state = {
      location: openLocation(resolve(process.env.BW_DATA_DIR || 'data', 'party-location.json')),
      playerMap: resolve(process.env.BW_PLAYER_MAP || '../assets/Working/A-v4-brackenwall-illustrated.png'),
      coords: resolve(process.env.BW_ATLAS_COORDS || '../assets/DM-Only/A-v4-street-atlas.coords.json'),
      places: null,
    };
  }
  return state;
}

export const playerPayload = () => playerView(getMap().location.get());

// DM only. Empty if the atlas file is missing: clicking the map still works.
export function placesList() {
  const map = getMap();
  if (!map.places) {
    try { map.places = existsSync(map.coords) ? placesFrom(JSON.parse(readFileSync(map.coords, 'utf8')), FIT) : []; } catch { map.places = []; }
  }
  return map.places;
}
