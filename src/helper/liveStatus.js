// Helpers for the live status, the last activity and the typical utilization (usage) of charge points.
// See https://github.com/chargeprice/chargeprice-api-docs/blob/master/api/v1/charging_stations/show.md

// Keys of charge_points.usage, in the order of the API (= order of the day selection)
export const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

// Weekday key of the given date, e.g. "wednesday". Date#getDay starts with Sunday = 0.
export function weekdayOf(date){
  return WEEKDAYS[(date.getDay() + 6) % 7];
}

export function utilizationAt(usage, weekday, hour){
  const day = usage && usage[weekday];
  if(!day || !Array.isArray(day.utilization)) return null;
  const value = day.utilization[hour];
  return typeof value === "number" ? value : null;
}

// true if at least one hour of the week has data
export function hasUsageData(usage){
  if(!usage) return false;
  return WEEKDAYS.some(day=>(usage[day] && usage[day].utilization || []).some(v=>typeof v === "number"));
}

// Live status per EVSE of a charge point of the API (charge_points.evses: evse_id, status and status_since in
// milliseconds, both null if unknown). Without the live status (charge_points.evses = null) only the EVSE IDs are known.
export function evsesOf(chargePoint){
  if(Array.isArray(chargePoint.evses)){
    return chargePoint.evses.map(evse=>({
      id: evse.evse_id,
      status: evse.status || null,
      statusSince: typeof evse.status_since === "number" ? new Date(evse.status_since) : null
    }));
  }
  return (chargePoint.evse_ids || []).map(id=>({ id: id, status: null, statusSince: null }));
}

// Latest status change of all EVSEs of a charge point (= the last activity), null if unknown
export function lastActivityOf(chargePoint){
  const times = (chargePoint.evses || []).map(e=>e.statusSince).filter(t=>t instanceof Date && !isNaN(t));
  if(times.length == 0) return null;
  return new Date(Math.max(...times.map(t=>t.getTime())));
}

// Rounded duration between a past date and now, e.g. { value: 25, unit: "minute" }. Used for "25min ago".
export function elapsedSince(date, now = new Date()){
  const minutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60000));
  if(minutes < 60) return { value: minutes, unit: "minute" };
  const hours = Math.floor(minutes / 60);
  // Up to 2 days in hours, e.g. "No activity for 32h"
  if(hours < 48) return { value: hours, unit: "hour" };
  const days = Math.floor(hours / 24);
  if(days < 14) return { value: days, unit: "day" };
  return { value: Math.floor(days / 7), unit: "week" };
}
