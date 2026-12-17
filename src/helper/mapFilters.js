// Extra map filters of the left panel, kept in this browser
const STORAGE_KEY = "cp-map-filters";

export const DEFAULT_FILTERS = {
  evOnly: true,          // only stations with a plug of the selected EV
  walletOnly: false,     // only stations payable with a tariff of the wallet
  maxPrice: null,        // per kWh, in the displayed currency
  current: "all",        // "all", "ac" or "dc"
  minPoints: 1,          // number of charging points
  freeParking: false,
  freeCharging: false
};

export function getMapFilters(){
  try { return Object.assign({}, DEFAULT_FILTERS, JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")); }
  catch(e) { return Object.assign({}, DEFAULT_FILTERS); }
}

export function setMapFilter(key, value){
  const filters = getMapFilters();
  filters[key] = value;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(filters)); } catch(e) {}
}

export function resetMapFilters(){
  try { localStorage.removeItem(STORAGE_KEY); } catch(e) {}
}

export function activeMapFilterCount(filters = getMapFilters()){
  return Object.keys(DEFAULT_FILTERS).filter(key=>filters[key] !== DEFAULT_FILTERS[key]).length;
}

// Filters on the station itself (no price needed). The power filter and the number of
// points apply to the same charging points.
export function matchesStation(station, filters, minPower = 0){
  if(filters.freeParking && !station.isFreeParking) return false;
  if(filters.freeCharging && !station.isFreeCharging) return false;
  if(filters.current == "all" && filters.minPoints <= 1) return true;

  const points = station.chargePoints.filter(cp=>cp.power >= minPower && (filters.current == "all" || cp.energyType == filters.current));
  return points.reduce((sum, cp)=>sum + (cp.count || 1), 0) >= filters.minPoints;
}

// Filters that need the price preview of the station
export function matchesPrice(preview, filters){
  if(filters.maxPrice == null && !filters.walletOnly) return true;
  if(!preview) return false;
  return filters.maxPrice == null || preview.pricePerKWh <= filters.maxPrice + 0.0001;
}
