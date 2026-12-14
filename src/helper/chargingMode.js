// Charging modes of the charge_prices API (options.charging_mode)
export const BATTERY_TARGET = "battery_target";
export const PARKING_TIME = "parking_time";

const MINUTES_PER_DAY = 1440;

// Parking time in minutes between two times of day (minutes since midnight).
// An end before the start (or equal to it) is on the next day, so the parking time is max. 24h.
export function parkingDuration(start, end){
  const diff = ((end - start) % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return diff == 0 ? MINUTES_PER_DAY : diff;
}

// Time of day (minutes since midnight) after the given duration, e.g. the end of the charge
export function timeOfDayAfter(start, duration){
  return Math.round(start + duration) % MINUTES_PER_DAY;
}

// Highest battery end level (%) the slider allows: the parking_time_battery_limit of the API, max. 100.
// Without a limit (e.g. in battery target mode) it's 100.
export function maxBatteryEnd(limit){
  if(limit == null) return 100;
  return Math.min(100, Math.max(1, Math.floor(limit)));
}
