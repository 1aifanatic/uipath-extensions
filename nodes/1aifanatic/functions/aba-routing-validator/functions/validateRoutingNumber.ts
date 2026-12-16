import { defineFunction } from "@uipath/coded-functions-js-sdk";

export default defineFunction({
  name: "validateRoutingNumber",
  description:
    "Check a US ABA routing number for nine digits and a valid checksum.",
  input: {
    type: "object",
    properties: {
      routingNumber: {
        type: "string",
        description: "US routing number as text, including any leading zeros.",
      },
    },
    required: ["routingNumber"],
    additionalProperties: false,
  },
  output: {
    type: "object",
    properties: {
      valid: {
        type: "boolean",
        description:
          "True when the number passes the format and checksum checks.",
      },
      reason: {
        type: "string",
        enum: ["OK", "INVALID_FORMAT", "ALL_ZEROS", "INVALID_CHECKSUM"],
        description: "OK on success or the first check that failed.",
      },
    },
    required: ["valid", "reason"],
    additionalProperties: false,
  },
  handler: ({ routingNumber }) => {
    if (
      typeof routingNumber !== "string" ||
      !/^[0-9]{9}$/.test(routingNumber)
    ) {
      return { valid: false, reason: "INVALID_FORMAT" } as const;
    }
    if (routingNumber === "000000000") {
      return { valid: false, reason: "ALL_ZEROS" } as const;
    }
    const weights = [3, 7, 1];
    let sum = 0;
    for (let i = 0; i < routingNumber.length; i++) {
      sum += Number(routingNumber[i]) * weights[i % 3];
    }
    return sum % 10 === 0
      ? ({ valid: true, reason: "OK" } as const)
      : ({ valid: false, reason: "INVALID_CHECKSUM" } as const);
  },
});
