import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import operation, { addBusinessDays } from "../functions/addBusinessDays.ts";

const ctx = {
  user: null,
  robot: null,
  platform: null,
  params: {},
  headers: {},
};
const fixtures = join(import.meta.dirname, "../fixtures");
for (const file of readdirSync(fixtures).filter((name) =>
  name.endsWith(".json"),
)) {
  it(file, () => {
    const fixture = JSON.parse(readFileSync(join(fixtures, file), "utf8"));
    expect(fixture.operation).toBe(operation.name);
    if (file.endsWith(".fault.json")) {
      expect(() => operation.handler(fixture.input, ctx)).toThrow(
        /valid calendar date/,
      );
    } else {
      expect(operation.handler(fixture.input, ctx)).toEqual(fixture.output);
    }
  });
}

it("keeps a weekend start date for a zero offset", () => {
  expect(addBusinessDays({ startDate: "2026-12-26", businessDays: 0 })).toEqual(
    {
      resultDate: "2026-12-26",
      businessDaysAdded: 0,
      weekendDaysSkipped: 0,
      holidaysSkipped: 0,
    },
  );
});
it("counts a holiday once and gives weekends precedence", () => {
  expect(
    addBusinessDays({
      startDate: "2026-12-24",
      businessDays: 1,
      holidays: ["2026-12-25", "2026-12-25", "2026-12-26"],
    }),
  ).toEqual({
    resultDate: "2026-12-28",
    businessDaysAdded: 1,
    weekendDaysSkipped: 2,
    holidaysSkipped: 1,
  });
});
it("accepts a seven-day workweek and crosses a year boundary", () => {
  expect(
    addBusinessDays({
      startDate: "2022-12-31",
      businessDays: 1,
      weekendDays: [],
    }).resultDate,
  ).toBe("2023-01-01");
});
it("skips a supplied holiday when moving backward", () => {
  expect(
    addBusinessDays({
      startDate: "2024-03-01",
      businessDays: -1,
      holidays: ["2024-02-29"],
    }).resultDate,
  ).toBe("2024-02-28");
});
it("preserves leading zeros in the year", () => {
  expect(
    addBusinessDays({
      startDate: "0099-12-31",
      businessDays: 1,
      weekendDays: [],
    }).resultDate,
  ).toBe("0100-01-01");
});
it("handles the maximum offset with only one working day per week", () => {
  const result = addBusinessDays({
    startDate: "2024-01-01",
    businessDays: 10000,
    weekendDays: [0, 2, 3, 4, 5, 6],
  });
  expect(result.weekendDaysSkipped).toBe(60000);
});
it.each(["2023-02-29", "2026-11-31", "0000-01-01", "2026-12-25T12:00:00Z"])(
  "rejects invalid date %s as a start or holiday",
  (value) => {
    expect(() =>
      addBusinessDays({ startDate: value, businessDays: 1 }),
    ).toThrow(/valid calendar date/);
    expect(() =>
      addBusinessDays({
        startDate: "2024-01-01",
        businessDays: 1,
        holidays: [value],
      }),
    ).toThrow(/valid calendar date/);
  },
);
it("treats null holidays and weekend days as omitted", () => {
  expect(
    addBusinessDays({
      startDate: "2026-12-23",
      businessDays: 3,
      holidays: null,
      weekendDays: null,
    }),
  ).toEqual(addBusinessDays({ startDate: "2026-12-23", businessDays: 3 }));
});
it("accepts 1000 holidays and rejects 1001", () => {
  const holidays = Array.from({ length: 1001 }, (_, i) =>
    new Date(Date.UTC(2030, 0, 1 + i)).toISOString().slice(0, 10),
  );
  const startDate = "2026-12-23";
  expect(
    addBusinessDays({
      startDate,
      businessDays: 1,
      holidays: holidays.slice(0, 1000),
    }).resultDate,
  ).toBe("2026-12-24");
  expect(() =>
    addBusinessDays({ startDate, businessDays: 1, holidays }),
  ).toThrow(/up to 1000 dates/);
});
it("rejects holidays and weekend days that are not lists", () => {
  const startDate = "2026-12-23";
  expect(() =>
    addBusinessDays({
      startDate,
      businessDays: 1,
      holidays: "2026-12-25" as never,
    }),
  ).toThrow(/up to 1000 dates/);
  expect(() =>
    addBusinessDays({ startDate, businessDays: 1, weekendDays: "06" as never }),
  ).toThrow(/weekend days/);
});
it.each([1.5, 10001, -10001])("rejects invalid offset %s", (businessDays) => {
  expect(() =>
    addBusinessDays({ startDate: "2024-01-01", businessDays }),
  ).toThrow(/whole number/);
});
it.each([
  { weekendDays: [0, 1, 2, 3, 4, 5, 6] },
  { weekendDays: [7] },
  { weekendDays: [1.5] },
])("rejects invalid weekends $weekendDays", ({ weekendDays }) => {
  expect(() =>
    addBusinessDays({ startDate: "2024-01-01", businessDays: 1, weekendDays }),
  ).toThrow(/weekend days/);
});
it.each([
  ["0001-01-01", -1],
  ["9999-12-31", 1],
] as const)("rejects overflow past %s", (startDate, businessDays) => {
  expect(() => addBusinessDays({ startDate, businessDays })).toThrow(
    /outside years/,
  );
});
