import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import operation from "../functions/validateRoutingNumber.ts";

const ctx = {
  user: null,
  robot: null,
  platform: null,
  params: {},
  headers: {},
};
const fixtures = join(import.meta.dirname, "..", "fixtures");

for (const name of readdirSync(fixtures)) {
  it(name, async () => {
    const fixture = JSON.parse(readFileSync(join(fixtures, name), "utf8"));
    expect(operation.name).toBe(fixture.operation);
    expect(await operation.handler(fixture.input, ctx)).toEqual(fixture.output);
  });
}

it.each([
  "",
  "12345678",
  "0123456720",
  " 012345672",
  "012345672\n",
  "01234-672",
  "０１２３４５６７２",
  123456780,
])("rejects malformed input %j", async (routingNumber) => {
  expect(await operation.handler({ routingNumber }, ctx)).toEqual({
    valid: false,
    reason: "INVALID_FORMAT",
  });
});

it("detects a single altered digit in every position", async () => {
  const number = "021000021";
  expect(await operation.handler({ routingNumber: number }, ctx)).toEqual({
    valid: true,
    reason: "OK",
  });
  for (let i = 0; i < number.length; i++) {
    const routingNumber =
      number.slice(0, i) + (Number(number[i]) + 1) + number.slice(i + 1);
    expect(await operation.handler({ routingNumber }, ctx)).toEqual({
      valid: false,
      reason: "INVALID_CHECKSUM",
    });
  }
});
