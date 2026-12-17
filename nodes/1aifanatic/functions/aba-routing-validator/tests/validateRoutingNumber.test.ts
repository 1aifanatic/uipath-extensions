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

it("accepts only the Federal Reserve prefixes", async () => {
  const issued = (prefix: number) =>
    prefix <= 12 ||
    (prefix >= 21 && prefix <= 32) ||
    (prefix >= 61 && prefix <= 72) ||
    prefix === 80;
  for (let prefix = 0; prefix < 100; prefix++) {
    const head = String(prefix).padStart(2, "0");
    const check =
      (10 - ((3 * Number(head[0]) + 7 * Number(head[1]) + 1) % 10)) % 10;
    // The third digit is 1, so prefix 00 does not stop at the ALL_ZEROS check.
    const routingNumber = `${head}100000${check}`;
    expect(
      await operation.handler({ routingNumber }, ctx),
      routingNumber,
    ).toEqual(
      issued(prefix)
        ? { valid: true, reason: "OK" }
        : { valid: false, reason: "INVALID_PREFIX" },
    );
  }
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
