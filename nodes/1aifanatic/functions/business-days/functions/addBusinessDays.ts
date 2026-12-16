import { defineFunction, FunctionError } from "@uipath/coded-functions-js-sdk";

function parseDate(value: string): number {
  const time = Date.parse(value);
  if (
    !Number.isFinite(time) ||
    value.length !== 10 ||
    value.startsWith("0000") ||
    new Date(time).toISOString().slice(0, 10) !== value
  ) {
    throw new FunctionError("Use a valid calendar date in YYYY-MM-DD form.", {
      errorCode: "INVALID_DATE",
    });
  }
  return time;
}

export function addBusinessDays({
  startDate,
  businessDays,
  holidays = [],
  weekendDays = [0, 6],
}: {
  startDate: string;
  businessDays: number;
  holidays?: string[];
  weekendDays?: number[];
}) {
  if (!Number.isInteger(businessDays) || Math.abs(businessDays) > 10000) {
    throw new FunctionError(
      "Enter a whole number of business days from -10000 to 10000.",
      { errorCode: "INVALID_OFFSET" },
    );
  }
  if (
    weekendDays.length > 6 ||
    weekendDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  ) {
    throw new FunctionError("Choose up to six weekend days from 0 to 6.", {
      errorCode: "INVALID_WEEKEND",
    });
  }
  const date = new Date(parseDate(startDate));
  const excluded = new Set(holidays.map(parseDate));
  const direction = Math.sign(businessDays);
  let weekendsSkipped = 0;
  let holidaysSkipped = 0;

  for (let remaining = Math.abs(businessDays); remaining > 0; ) {
    date.setUTCDate(date.getUTCDate() + direction);
    if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) {
      throw new FunctionError("The result is outside years 0001 to 9999.", {
        errorCode: "DATE_OUT_OF_RANGE",
      });
    }
    if (weekendDays.includes(date.getUTCDay())) weekendsSkipped++;
    else if (excluded.has(date.getTime())) holidaysSkipped++;
    else remaining--;
  }

  return {
    resultDate: date.toISOString().slice(0, 10),
    businessDaysAdded: businessDays,
    weekendsSkipped,
    holidaysSkipped,
  };
}

export default defineFunction({
  name: "addBusinessDays",
  description:
    "Move a date forward or backward by a number of business days, skipping weekends and supplied holidays.",
  input: {
    type: "object",
    properties: {
      startDate: {
        type: "string",
        pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$",
        description:
          "Start date in YYYY-MM-DD form. Counting begins on the next or previous day.",
      },
      businessDays: {
        type: "integer",
        minimum: -10000,
        maximum: 10000,
        description:
          "Number of business days to add. Use a negative number to count backward or zero to keep the start date.",
      },
      holidays: {
        type: "array",
        maxItems: 1000,
        items: { type: "string", pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" },
        description:
          "Dates to exclude in YYYY-MM-DD form. Leave empty to use only the weekend rule.",
      },
      weekendDays: {
        type: "array",
        maxItems: 6,
        items: { type: "integer", minimum: 0, maximum: 6 },
        description:
          "Weekdays to skip, from Sunday (0) to Saturday (6). Defaults to [0, 6]. Use [] for no weekends.",
      },
    },
    required: ["startDate", "businessDays"],
    additionalProperties: false,
  },
  output: {
    type: "object",
    properties: {
      resultDate: {
        type: "string",
        description: "Calculated date in YYYY-MM-DD form.",
      },
      businessDaysAdded: {
        type: "integer",
        description: "Signed number of business days applied.",
      },
      weekendsSkipped: {
        type: "integer",
        description: "Number of weekend dates skipped.",
      },
      holidaysSkipped: {
        type: "integer",
        description: "Number of holiday dates skipped outside the weekend.",
      },
    },
    required: [
      "resultDate",
      "businessDaysAdded",
      "weekendsSkipped",
      "holidaysSkipped",
    ],
    additionalProperties: false,
  },
  handler: (input) => addBusinessDays(input),
});
