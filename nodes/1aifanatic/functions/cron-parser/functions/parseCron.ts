import { defineFunction, FunctionError } from "@uipath/coded-functions-js-sdk";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function invalid(message: string): never {
  throw new FunctionError(message, { errorCode: "INVALID_CRON" });
}

function field(raw: string, min: number, max: number, label: string) {
  const values = new Set<number>();
  for (const part of raw.split(",")) {
    const match = /^(\*|\d{1,2})(?:-(\d{1,2}))?(?:\/(\d{1,2}))?$/.exec(part);
    if (!match) invalid(`Invalid ${label} field.`);
    const [, start, end, step] = match;
    const wildcard = start === "*";
    const first = wildcard ? min : Number(start);
    const last = wildcard ? max : Number(end ?? start);
    const stride = Number(step ?? 1);
    if (
      (wildcard && end) ||
      (!wildcard && step && !end) ||
      first < min ||
      last > max ||
      first > last ||
      stride < 1
    ) {
      invalid(`Invalid ${label} range or step.`);
    }
    if (stride > 1 && stride > last - first) {
      invalid(
        `The ${label} step ${stride} is larger than its range. Some cron tools accept it and match only the first value, ${first}.`,
      );
    }
    for (let n = first; n <= last; n += stride) values.add(n);
  }
  return [...values].sort((a, b) => a - b);
}

export function parseCron({
  expression,
  after,
  count = 3,
}: {
  expression: string;
  after: string;
  count?: number;
}) {
  if (!Number.isInteger(count) || count < 1 || count > 10) {
    throw new FunctionError("Count must be an integer from 1 to 10.", {
      errorCode: "INVALID_COUNT",
    });
  }
  const since = new Date(after);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(after) ||
    Number.isNaN(since.getTime()) ||
    since.toISOString().slice(0, 19) !== after.slice(0, 19)
  ) {
    throw new FunctionError(
      "Use a real UTC date and time such as 2026-01-01T00:00:00Z.",
      { errorCode: "INVALID_AFTER" },
    );
  }
  if (expression.length > 256)
    invalid("The expression exceeds 256 characters.");
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) invalid("Expected five numeric cron fields.");
  const minutes = field(parts[0], 0, 59, "minute");
  const hours = field(parts[1], 0, 23, "hour");
  const dates = field(parts[2], 1, 31, "day of month");
  const selectedMonths = field(parts[3], 1, 12, "month");
  const days = new Set(field(parts[4], 0, 7, "weekday").map((day) => day % 7));
  const either = !parts[2].startsWith("*") && !parts[4].startsWith("*");
  const minuteText =
    minutes.length === 60
      ? "Every minute"
      : `At minute${minutes.length === 1 ? "" : "s"} ${minutes.join(", ")}`;
  const hourText =
    hours.length === 24
      ? "every hour"
      : `hour${hours.length === 1 ? "" : "s"} ${hours.join(", ")}`;
  const time =
    hours.length === 1 && minutes.length === 1
      ? `At ${String(hours[0]).padStart(2, "0")}:${String(minutes[0]).padStart(2, "0")} UTC`
      : `${minuteText} of ${hourText} UTC`;
  const dateRules = [];
  if (parts[2] !== "*")
    dateRules.push(
      `day${dates.length === 1 ? "" : "s"} ${dates.join(", ")} of the month`,
    );
  if (parts[4] !== "*")
    dateRules.push([...days].map((day) => weekdays[day]).join(", "));
  const dateText = dateRules.length
    ? `on ${dateRules.join(either ? " or " : " and ")}`
    : "every day";
  const monthText =
    selectedMonths.length === 12
      ? ""
      : ` in ${selectedMonths.map((m) => months[m - 1]).join(", ")}`;
  const description = `${time} ${dateText}${monthText}.`;

  const nextRuns: string[] = [];
  const day = new Date(since);
  day.setUTCHours(0, 0, 0, 0);
  // Weekdays and dates repeat after one 400-year Gregorian cycle.
  for (
    let i = 0;
    i <= 146097 && day.getUTCFullYear() <= 9999;
    i++, day.setUTCDate(day.getUTCDate() + 1)
  ) {
    if (!selectedMonths.includes(day.getUTCMonth() + 1)) continue;
    const dateMatches = dates.includes(day.getUTCDate());
    const dayMatches = days.has(day.getUTCDay());
    if (!(either ? dateMatches || dayMatches : dateMatches && dayMatches))
      continue;
    for (const hour of hours) {
      for (const minute of minutes) {
        const run = day.getTime() + (hour * 60 + minute) * 60000;
        if (run <= since.getTime()) continue;
        nextRuns.push(new Date(run).toISOString());
        if (nextRuns.length === count) return { description, nextRuns };
      }
    }
  }
  throw new FunctionError(
    "The schedule has too few matching dates within 400 years or before year 10000.",
    { errorCode: "NO_MATCH" },
  );
}

export default defineFunction({
  name: "parseCron",
  description:
    "Explain a five-field cron schedule and list its upcoming runs in UTC.",
  input: {
    type: "object",
    properties: {
      expression: {
        type: "string",
        minLength: 1,
        maxLength: 256,
        description:
          "Numeric cron fields for minute, hour, day of month, month and weekday. Sunday is 0 or 7.",
      },
      after: {
        type: "string",
        maxLength: 24,
        pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,3})?Z$",
        description:
          "Exclusive UTC start time, for example 2026-01-01T00:00:00Z.",
      },
      count: {
        type: "integer",
        minimum: 1,
        maximum: 10,
        default: 3,
        description:
          "Number of future runs to return, from 1 to 10. Defaults to 3.",
      },
    },
    required: ["expression", "after"],
    additionalProperties: false,
  },
  output: {
    type: "object",
    properties: {
      description: {
        type: "string",
        description: "Schedule in plain language, in UTC.",
      },
      nextRuns: {
        type: "array",
        items: { type: "string" },
        description:
          "Matching UTC timestamps after the supplied time, in ascending order.",
      },
    },
    required: ["description", "nextRuns"],
    additionalProperties: false,
  },
  handler: (input) => parseCron(input),
});
