import { expect, it } from "vitest";
import { assignPositions, blankStop, insertStop, inspectStops, parseCoordinates, type DraftStop } from "./builder-model";

const entry = (key: string, day: number): DraftStop => ({ key, stop: { ...blankStop, title: key, day_index: day } });

it("inserts around a stop and repositions across days while keeping stable editor keys", () => {
  const first = entry("Teatro", 0);
  const second = entry("Corso", 0);
  const third = entry("Mare", 1);
  const reordered = insertStop([first, second, third], second, { day: 0, key: "Teatro" });
  expect(reordered.map(({ key }) => key)).toEqual(["Corso", "Teatro", "Mare"]);
  const moved = insertStop(reordered, second, { day: 1, key: "Mare", after: true });
  expect(assignPositions(moved).map(({ title, day_index, position }) => [title, day_index, position]))
    .toEqual([["Teatro", 0, 0], ["Mare", 1, 0], ["Corso", 1, 1]]);
});

it("warns about a duration overlap, closure and an unmapped stop and totals walking within days", () => {
  const first = entry("Teatro", 0);
  const second = entry("Corso", 0);
  const third = entry("Mare", 1);
  Object.assign(first.stop, { start_time: "09:00", duration_minutes: 60, latitude: 0, longitude: 0 });
  Object.assign(second.stop, { start_time: "09:30", opening_hours: "9:45–18:00", latitude: 0, longitude: 0.013, price_eur: 0 });
  const result = inspectStops([first, second, third], new Map());
  expect(result.warnings).toEqual([
    "Corso · orari sovrapposti", "Corso · inizia prima che finisca la tappa precedente",
    "Corso · fuori orario di apertura", "Mare · coordinate mancanti",
  ]);
  expect(result.price).toEqual({ total: 0, incomplete: true });
  expect(result.walking).toBe(19);
});

it("accepts a pin link and raw coordinates with range checks", () => {
  expect(parseCoordinates("0, 180")).toEqual({ lat: 0, lng: 180 });
  expect(parseCoordinates("https://www.google.com/maps/place/X/@37.8,15.2,17z/data=!3d37.8521!4d15.2859"))
    .toEqual({ lat: 37.8521, lng: 15.2859 });
  expect(parseCoordinates("91, 15.28")).toBeNull();
});
