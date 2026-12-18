import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import operation from "../functions/shieldText.ts";

const ctx = {
  user: null,
  robot: null,
  platform: null,
  params: {},
  headers: {},
};
const fixtures = join(import.meta.dirname, "..", "fixtures");

type Input = Record<string, unknown>;
interface Result {
  operation: string;
  text: string;
  findings: { type: string; start: number; end: number; replacement: string }[];
  tokens: Record<string, string>;
  unknownTokens: string[];
}
const run = async (input: Input) =>
  (await operation.handler(input as never, ctx)) as Result;
const mask = (text: string, extra: Input = {}) =>
  run({ operation: "mask", text, ...extra });
const found = async (text: string, extra: Input = {}) =>
  (await mask(text, extra)).findings.map(
    (f) => `${f.type}:${text.slice(f.start, f.end)}`,
  );
const errorCode = async (input: Input) => {
  try {
    await run(input);
  } catch (error) {
    return (error as { errorCode?: string }).errorCode;
  }
  return "no error";
};

for (const name of readdirSync(fixtures).filter(
  (n) => !n.endsWith(".fault.json"),
)) {
  it(`fixture ${name}`, async () => {
    const fixture = JSON.parse(readFileSync(join(fixtures, name), "utf8"));
    expect(operation.name).toBe(fixture.operation);
    expect(await run(fixture.input)).toEqual(fixture.output);
  });
}

describe("cards", () => {
  it.each([
    "4111111111111111",
    "4012888888881881",
    "4222222222222",
    "5555555555554444",
    "2223003122003222",
    "378282246310005",
    "371449635398431",
    "6011111111111117",
    "30569309025904",
    "38520000023237",
    "3530111333300000",
    "6200000000000005",
  ])("finds the test card %s", async (card) => {
    expect(await found(`Card: ${card}.`)).toEqual([`CARD:${card}`]);
  });

  it("finds cards in groups, before an expiry date and before a letter", async () => {
    expect(
      await found(
        "Use 4111 1111 1111 1111 12 27, 5555-5555-5555-4444 or 3782 822463 10005x.",
        { types: ["CARD"] },
      ),
    ).toEqual([
      "CARD:4111 1111 1111 1111",
      "CARD:5555-5555-5555-4444",
      "CARD:3782 822463 10005",
    ]);
  });

  it("does not split a longer reference number to find a card", async () => {
    expect(await found("Order 41111111111111110000 shipped.")).toEqual([]);
  });

  it("misses every single-digit change to a card number", async () => {
    const card = "4111111111111111";
    for (let i = 0; i < card.length; i++) {
      const changed =
        card.slice(0, i) + ((Number(card[i]) + 1) % 10) + card.slice(i + 1);
      expect(await found(changed, { types: ["CARD"] }), changed).toEqual([]);
    }
  });

  it("needs a card network prefix as well as the Luhn check", async () => {
    const body = "900000000000000";
    let check = 0;
    for (; check < 10; check++) {
      const digits = body + check;
      let sum = 0;
      for (let i = 0; i < digits.length; i++) {
        let d = Number(digits[digits.length - 1 - i]);
        if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
        sum += d;
      }
      if (sum % 10 === 0) break;
    }
    expect(await found(body + check, { types: ["CARD"] })).toEqual([]);
  });
});

describe("IBANs", () => {
  it("finds IBANs in one piece or in groups of four", async () => {
    expect(
      await found(
        "Pay GB82 WEST 1234 5698 7654 32 OK, DE89370400440532013000 or NL91ABNA0417164300.",
      ),
    ).toEqual([
      "IBAN:GB82 WEST 1234 5698 7654 32",
      "IBAN:DE89370400440532013000",
      "IBAN:NL91ABNA0417164300",
    ]);
  });

  it("misses every single-character change to an IBAN", async () => {
    const iban = "DE89370400440532013000";
    for (let i = 2; i < iban.length; i++) {
      const changed =
        iban.slice(0, i) + ((Number(iban[i]) + 1) % 10) + iban.slice(i + 1);
      expect(await found(changed, { types: ["IBAN"] }), changed).toEqual([]);
    }
  });

  it("skips lowercase IBANs and the check digits 00, 01 and 99", async () => {
    expect(await found("de89370400440532013000", { types: ["IBAN"] })).toEqual(
      [],
    );
    expect(await found("GB01 WEST 1234 5698 7654 32")).toEqual([]);
  });
});

describe("US social security numbers", () => {
  it.each([
    ["123-45-6789", true],
    ["123 45 6789", true],
    ["078-05-1120", true],
    ["000-12-3456", false],
    ["666-12-3456", false],
    ["912-34-5678", false],
    ["123-00-4567", false],
    ["123-45-0000", false],
    ["123-45 6789", false],
    ["123456789", false],
  ])("%s is found: %s", async (ssn, expected) => {
    expect(await found(`Number ${ssn} here.`, { types: ["US_SSN"] })).toEqual(
      expected ? [`US_SSN:${ssn}`] : [],
    );
  });

  it("finds nine bare digits only after an SSN label", async () => {
    expect(
      await found("SSN: 123456789, social security number 234567890."),
    ).toEqual(["US_SSN:123456789", "US_SSN:234567890"]);
  });
});

describe("other types", () => {
  it("finds account numbers only after an account label", async () => {
    expect(
      await found(
        "Account number: 12345678, acct#9876543210, a/c 4521-8890, account 12.",
      ),
    ).toEqual([
      "ACCOUNT_NUMBER:12345678",
      "ACCOUNT_NUMBER:9876543210",
      "ACCOUNT_NUMBER:4521-8890",
    ]);
  });

  it("finds email addresses", async () => {
    expect(
      await found("Write to jane.doe+billing@example.co.uk, not to a@b."),
    ).toEqual(["EMAIL:jane.doe+billing@example.co.uk"]);
  });

  it("reads phone numbers with the default country", async () => {
    expect(await found("Call (415) 555-2671 or +44 20 7946 0958.")).toEqual([
      "PHONE:(415) 555-2671",
      "PHONE:+44 20 7946 0958",
    ]);
    expect(
      await found("Call 020 7946 0958.", { defaultCountry: "GB" }),
    ).toEqual(["PHONE:020 7946 0958"]);
  });

  it("leaves dates, invoice numbers and order numbers alone", async () => {
    expect(
      await found(
        "On 2026-12-18 and 12/18/2026 we sent invoice 1234567890 for order 20261218.",
      ),
    ).toEqual([]);
  });

  it("lets an email win over the phone number inside it", async () => {
    expect(await found("Mail john4155550100@example.com today.")).toEqual([
      "EMAIL:john4155550100@example.com",
    ]);
  });

  it("finds only the chosen types", async () => {
    expect(
      await found("Card 4111111111111111, mail jane@example.com.", {
        types: ["EMAIL"],
      }),
    ).toEqual(["EMAIL:jane@example.com"]);
  });
});

describe("tokens", () => {
  it("gives the same value the same token", async () => {
    const result = await mask(
      "SSN 123-45-6789, again 123 45 6789, card 4111111111111111.",
    );
    expect(result.text).toBe(
      "SSN [US_SSN_1], again [US_SSN_1], card [CARD_1].",
    );
    expect(result.tokens).toEqual({
      "[US_SSN_1]": "123-45-6789",
      "[CARD_1]": "4111111111111111",
    });
  });

  it("skips a token number that the text already holds", async () => {
    const text = "Template [CARD_1], real card 4111111111111111.";
    const masked = await mask(text);
    expect(masked.text).toBe("Template [CARD_1], real card [CARD_2].");
    const restored = await run({
      operation: "restore",
      text: masked.text,
      tokens: masked.tokens,
    });
    expect(restored.text).toBe(text);
    expect(restored.unknownTokens).toEqual(["[CARD_1]"]);
  });

  it("restores every sample text exactly", async () => {
    const samples = [
      "My card 4111 1111 1111 1111 was charged twice. Call me on +1 415 555 0100.",
      "Pay GB82 WEST 1234 5698 7654 32 from account no. 12345678 for jane@example.com.",
      "SSN 078-05-1120 and ssn: 234567890, card 3782 822463 10005.",
    ];
    for (const text of samples) {
      const masked = await mask(text);
      expect(masked.findings.length, text).toBeGreaterThan(0);
      for (const f of masked.findings) {
        expect(masked.tokens[f.replacement]).toBe(text.slice(f.start, f.end));
      }
      const restored = await run({
        operation: "restore",
        text: masked.text,
        tokens: masked.tokens,
      });
      expect(restored.text).toBe(text);
      expect(restored.unknownTokens).toEqual([]);
    }
  });

  it("reports tokens that the map does not hold and keeps them", async () => {
    const result = await run({
      operation: "restore",
      text: "Refund [CARD_1] and [CARD_3].",
      tokens: { "[CARD_1]": "4111111111111111" },
    });
    expect(result).toEqual({
      operation: "restore",
      text: "Refund 4111111111111111 and [CARD_3].",
      findings: [],
      tokens: {},
      unknownTokens: ["[CARD_3]"],
    });
  });
});

it("masks values in place in mask mode", async () => {
  const result = await mask(
    "Card 4111 1111 1111 1111, SSN 123-45-6789, GB82 WEST 1234 5698 7654 32, jane.doe@example.com, account 12345.",
    { mode: "mask" },
  );
  expect(result.text).toBe(
    "Card **** **** **** 1111, SSN ***-**-6789, GB** **** **** **** **54 32, j*******@example.com, account *****.",
  );
  expect(result.tokens).toEqual({});
});

it("treats null optional inputs as not set", async () => {
  const text = "Card 4111111111111111.";
  expect(
    await mask(text, { mode: null, types: null, defaultCountry: null }),
  ).toEqual(await mask(text));
});

it.each([
  [{ operation: "hide", text: "x" }, "INVALID_OPERATION"],
  [{ operation: "mask", text: 5 }, "INVALID_TEXT"],
  [{ operation: "mask", text: "x".repeat(100_001) }, "INVALID_TEXT"],
  [{ operation: "mask", text: "x", mode: "hash" }, "INVALID_MODE"],
  [{ operation: "mask", text: "x", types: ["NAME"] }, "INVALID_TYPES"],
  [{ operation: "mask", text: "x", types: "CARD" }, "INVALID_TYPES"],
  [{ operation: "mask", text: "x", defaultCountry: "XX" }, "INVALID_COUNTRY"],
  [{ operation: "restore", text: "x" }, "INVALID_TOKENS"],
  [{ operation: "restore", text: "x", tokens: [] }, "INVALID_TOKENS"],
  [
    { operation: "restore", text: "x", tokens: { "[CARD_1]": 4 } },
    "INVALID_TOKENS",
  ],
])("rejects %j with %s", async (input, code) => {
  expect(await errorCode(input)).toBe(code);
});

it.each([
  ["an account label", "account"],
  ["an SSN label", "ssn"],
])(
  "reads %s followed by 99,000 spaces in linear time",
  async (_label, word) => {
    const started = performance.now();
    await mask(`${word}${" ".repeat(99_000)}x`);
    expect(performance.now() - started).toBeLessThan(1500);
  },
);
