import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import operation, { parseCron } from "../functions/parseCron.ts";

const dir = join(import.meta.dirname, "..", "fixtures");
for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
  it(file, () => {
    const fixture = JSON.parse(readFileSync(join(dir, file), "utf8"));
    expect(fixture.operation).toBe(operation.name);
    if (file.endsWith(".fault.json")) {
      expect(() => parseCron(fixture.input)).toThrow(
        expect.objectContaining(fixture.error),
      );
    } else {
      expect(parseCron(fixture.input)).toEqual(fixture.output);
    }
  });
}

const after = "2026-01-01T00:00:00Z";
const withCode = (errorCode: string) => expect.objectContaining({ errorCode });

it.each([
  ["* * * * *", "Every minute of every hour UTC every day."],
  ["5 * * * *", "At minute 5 of every hour UTC every day."],
  ["* 9 * * *", "Every minute of hour 9 UTC every day."],
  ["0,30 9,17 * * *", "At minutes 0, 30 of hours 9, 17 UTC every day."],
  ["0 0 1,15 1,7 *", "At 00:00 UTC on days 1, 15 of the month in Jan, Jul."],
  ["0 0 */15 * 1", "At 00:00 UTC on days 1, 16, 31 of the month and Mon."],
])("describes %s", (expression, description) => {
  expect(parseCron({ expression, after }).description).toBe(description);
});
it("sorts and deduplicates ranges, steps and lists across midnight", () => {
  expect(
    parseCron({
      expression: "15,0-45/15 23,0 * * *",
      after: "2026-12-31T23:30:00.001Z",
    }).nextRuns,
  ).toEqual([
    "2026-12-31T23:45:00.000Z",
    "2027-01-01T00:00:00.000Z",
    "2027-01-01T00:15:00.000Z",
  ]);
});
it("counts from the start of each field", () => {
  expect(parseCron({ expression: "*/30 */2 * * *", after }).nextRuns).toEqual([
    "2026-01-01T00:30:00.000Z",
    "2026-01-01T02:00:00.000Z",
    "2026-01-01T02:30:00.000Z",
  ]);
});
it("interprets both 0 and 7 as Sunday", () => {
  expect(parseCron({ expression: "0 0 * * 0,7", after, count: 2 })).toEqual({
    description: "At 00:00 UTC on Sun.",
    nextRuns: ["2026-01-04T00:00:00.000Z", "2026-01-11T00:00:00.000Z"],
  });
});
it("matches either restricted day field, within the selected month", () => {
  expect(parseCron({ expression: "0 0 1 2 1", after, count: 2 })).toEqual({
    description: "At 00:00 UTC on day 1 of the month or Mon in Feb.",
    nextRuns: ["2026-02-01T00:00:00.000Z", "2026-02-02T00:00:00.000Z"],
  });
});
it("combines a wildcard day step with a weekday", () => {
  expect(
    parseCron({ expression: "0 0 */2 * 1", after, count: 2 }).nextRuns,
  ).toEqual(["2026-01-05T00:00:00.000Z", "2026-01-19T00:00:00.000Z"]);
});
it("skips the non-leap century", () => {
  const result = parseCron({
    expression: "0 0 29 2 *",
    after: "2096-02-29T00:00:00Z",
    count: 10,
  });
  expect(result.nextRuns).toHaveLength(10);
  expect(result.nextRuns[0]).toBe("2104-02-29T00:00:00.000Z");
});
it("terminates for impossible dates", () => {
  expect(() => parseCron({ expression: "0 0 31 2 *", after })).toThrow(
    withCode("NO_MATCH"),
  );
});
it("does not return extended years", () => {
  expect(() =>
    parseCron({ expression: "* * * * *", after: "9999-12-31T23:59:00Z" }),
  ).toThrow(withCode("NO_MATCH"));
});
it.each([
  "0 0 * *",
  "0 0 0 * * *",
  "60 0 * * *",
  "0 24 * * *",
  "0 0 0 * *",
  "0 0 * 13 *",
  "0 0 * * 8",
  "1-0 * * * *",
  "*/0 * * * *",
  "*/-2 * * * *",
  "1,,2 * * * *",
  "0 0 * * MON",
  "*-2 * * * *",
  "5/3 * * * *",
  "*/60 * * * *",
  "0 */24 * * *",
  "0 0 */31 * *",
  "0-30/45 * * * *",
  "*".repeat(257),
])("rejects %s", (expression) => {
  expect(() => parseCron({ expression, after })).toThrow(
    withCode("INVALID_CRON"),
  );
});
it.each([
  "2026-02-29T00:00:00Z",
  "2026-01-01T24:00:00Z",
  "2026-01-01T00:00:00",
  "2026-01-01T00:00:00+05:00",
  "2026-01-01T00:60:00Z",
])("rejects invalid or non-UTC date %s", (invalid) => {
  expect(() => parseCron({ expression: "* * * * *", after: invalid })).toThrow(
    withCode("INVALID_AFTER"),
  );
});
it("says what other cron tools do with a step larger than its range", () => {
  expect(() => parseCron({ expression: "10-30/45 * * * *", after })).toThrow(
    "The minute step 45 is larger than its range. Some cron tools accept it and match only the first value, 10.",
  );
});
it("accepts a step of 1 on a single value", () => {
  expect(parseCron({ expression: "5-5/1 * * * *", after })).toEqual(
    parseCron({ expression: "5 * * * *", after }),
  );
});
it("accepts the largest step that still repeats", () => {
  expect(parseCron({ expression: "*/59 * * * *", after }).nextRuns).toEqual([
    "2026-01-01T00:59:00.000Z",
    "2026-01-01T01:00:00.000Z",
    "2026-01-01T01:59:00.000Z",
  ]);
});
it("puts the handler's timestamp format in the input schema", () => {
  const { pattern } = (
    operation.input as { properties: { after: { pattern: string } } }
  ).properties.after;
  const format = new RegExp(pattern);
  for (const value of ["2026-01-01T00:00:00Z", "2026-12-31T23:30:00.001Z"]) {
    expect(format.test(value), value).toBe(true);
    expect(() =>
      parseCron({ expression: "* * * * *", after: value }),
    ).not.toThrow();
  }
  for (const value of [
    "tomorrow",
    "2026-01-01T00:00:00",
    "2026-01-01T00:00:00+05:00",
    "2026-01-01 00:00:00Z",
    "2026-01-01T00:00:00.0001Z",
  ]) {
    expect(format.test(value), value).toBe(false);
    expect(() => parseCron({ expression: "* * * * *", after: value })).toThrow(
      withCode("INVALID_AFTER"),
    );
  }
});
it.each([1.5, 11, -1])("rejects count %i", (count) => {
  expect(() => parseCron({ expression: "* * * * *", after, count })).toThrow(
    withCode("INVALID_COUNT"),
  );
});
