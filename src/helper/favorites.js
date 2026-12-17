// Favorite stations and EVs, kept in this browser (the API has no favorites yet).
// Favorite trips are the saved trips of the user's account (see routePlanner.js).
const STORAGE_KEY = "cp-favorites";
const EVENT = "cp-favorites-changed";

function read(){
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
    return { pois: Array.isArray(value.pois) ? value.pois : [], evs: Array.isArray(value.evs) ? value.evs : [] };
  } catch(e) { return { pois: [], evs: [] }; }
}

function write(favorites){
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites)); } catch(e) {}
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function getFavorites(){ return read(); }

export function isFavorite(kind, id){ return read()[kind].some(f=>f.id == id); }

// kind: "pois" or "evs". Returns true if the entry is a favorite afterwards.
export function toggleFavorite(kind, entry){
  const favorites = read();
  const exists = favorites[kind].some(f=>f.id == entry.id);
  favorites[kind] = exists ? favorites[kind].filter(f=>f.id != entry.id) : favorites[kind].concat([entry]);
  write(favorites);
  return !exists;
}

export function onFavoritesChanged(callback){ window.addEventListener(EVENT, callback); }

// Only what is needed to list the station and draw its pin
export function poiEntry(station){
  return {
    id: station.id, name: station.name, address: station.address, network: station.network,
    latitude: station.latitude, longitude: station.longitude,
    maxPower: (station.chargePoints || []).reduce((max, cp)=>Math.max(max, cp.power || 0), 0)
  };
}
