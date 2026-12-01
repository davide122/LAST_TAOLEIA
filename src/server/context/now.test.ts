import { describe, expect, it } from "vitest";
import { describeWeather, partOfDay } from "./now";

describe("moment in Taormina", () => {
  it("names the part of the day", () => {
    expect(partOfDay(9)).toBe("morning");
    expect(partOfDay(13)).toBe("lunchtime");
    expect(partOfDay(20)).toBe("evening");
    expect(partOfDay(23)).toBe("late evening");
  });
  it("describes WMO weather codes", () => {
    expect(describeWeather(0)).toBe("clear sky");
    expect(describeWeather(63)).toBe("rain");
    expect(describeWeather(95)).toBe("thunderstorm");
  });
});
