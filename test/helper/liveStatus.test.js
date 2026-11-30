import {
  weekdayOf, hasUsageData, lastActivityOf, elapsedSince, evsesOf, WEEKDAYS
} from '../../src/helper/liveStatus'

function usageWith(values){
  return WEEKDAYS.reduce((memo, day)=>{
    memo[day] = { utilization: values[day] || new Array(24).fill(null) };
    return memo;
  }, {});
}

// 2026-11-25 is a Wednesday
const wednesday = (h, m=0) => new Date(2026, 10, 25, h, m);

test('weekdayOf', () => {
  expect(weekdayOf(wednesday(10))).toBe("wednesday");
  expect(weekdayOf(new Date(2026, 10, 29))).toBe("sunday");
  expect(weekdayOf(new Date(2026, 10, 30))).toBe("monday");
});

test('hasUsageData', () => {
  expect(hasUsageData(null)).toBe(false);
  expect(hasUsageData(usageWith({}))).toBe(false);
  const values = new Array(24).fill(null);
  values[3] = 0;
  expect(hasUsageData(usageWith({ sunday: values }))).toBe(true);
});

test('lastActivityOf takes the latest status change', () => {
  const chargePoint = { evses: [
    { id: "A", statusSince: new Date(2026, 10, 25, 9) },
    { id: "B", statusSince: new Date(2026, 10, 25, 11) },
    { id: "C", statusSince: null }
  ]};
  expect(lastActivityOf(chargePoint)).toEqual(new Date(2026, 10, 25, 11));
  expect(lastActivityOf({ evses: [] })).toBeNull();
  expect(lastActivityOf({})).toBeNull();
});

test('evsesOf parses the live status per EVSE', () => {
  const since = Date.UTC(2026, 10, 25, 10);
  const chargePoint = {
    evse_ids: ["A", "B", "C"],
    evses: [
      { evse_id: "A", status: "charging", status_since: since },
      { evse_id: "B", status: "available", status_since: null },
      { evse_id: "C", status: null, status_since: null }
    ]
  };

  expect(evsesOf(chargePoint)).toEqual([
    { id: "A", status: "charging", statusSince: new Date(since) },
    { id: "B", status: "available", statusSince: null },
    { id: "C", status: null, statusSince: null }
  ]);
});

test('evsesOf falls back to the EVSE IDs without live status', () => {
  expect(evsesOf({ evse_ids: ["A"], evses: null })).toEqual([{ id: "A", status: null, statusSince: null }]);
  expect(evsesOf({})).toEqual([]);
});

test('elapsedSince', () => {
  const now = wednesday(12);
  expect(elapsedSince(new Date(now.getTime() - 25*60000), now)).toEqual({ value: 25, unit: "minute" });
  expect(elapsedSince(new Date(now.getTime() - 32*3600000), now)).toEqual({ value: 32, unit: "hour" });
  expect(elapsedSince(new Date(now.getTime() - 3*86400000), now)).toEqual({ value: 3, unit: "day" });
  expect(elapsedSince(new Date(now.getTime() - 15*86400000), now)).toEqual({ value: 2, unit: "week" });
  // Clock skew: never negative
  expect(elapsedSince(new Date(now.getTime() + 60000), now)).toEqual({ value: 0, unit: "minute" });
});
