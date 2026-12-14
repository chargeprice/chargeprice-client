import { parkingDuration, timeOfDayAfter, maxBatteryEnd } from '../../src/helper/chargingMode';

test('parkingDuration', () => {
  expect(parkingDuration(18*60, 18*60+30)).toBe(30);
  // End before the start: on the next day
  expect(parkingDuration(22*60, 1*60)).toBe(3*60);
  // Same time: 24h
  expect(parkingDuration(600, 600)).toBe(1440);
});

test('timeOfDayAfter', () => {
  expect(timeOfDayAfter(18*60, 20)).toBe(18*60+20);
  expect(timeOfDayAfter(23*60, 90)).toBe(30);
});

test('maxBatteryEnd', () => {
  expect(maxBatteryEnd(null)).toBe(100);
  expect(maxBatteryEnd(60.7)).toBe(60);
  expect(maxBatteryEnd(140)).toBe(100);
});
