# Cron Parser

Use `parseCron` to preview a schedule before you use it in a workflow. It explains a numeric five-field cron expression and returns the matching timestamps after a given time, in UTC. It never starts or schedules jobs.

## Example

For a weekday job at 09:30 UTC, start the preview at the exact time of a Friday run.

```json
{
  "expression": "30 9 * * 1-5",
  "after": "2026-12-18T09:30:00Z",
  "count": 2
}
```

The preview starts on Monday because it excludes the supplied timestamp.

```json
{
  "description": "At 09:30 UTC on Mon, Tue, Wed, Thu, Fri.",
  "nextRuns": ["2026-12-21T09:30:00.000Z", "2026-12-22T09:30:00.000Z"]
}
```

## Inputs

- `expression` accepts up to 256 characters. Give the minute (0–59), hour (0–23), day of month (1–31), month (1–12), and weekday (0–7). Both 0 and 7 mean Sunday.
- `after` is a UTC timestamp with seconds, an optional fraction of up to three digits, and a trailing `Z`, such as `2026-01-01T00:00:00Z`. The input schema carries the same pattern.
- `count` is an integer from 1 to 10. It defaults to 3.

Use `*` for all values, commas for lists, and ascending ranges such as `1-5`. Steps apply to wildcards and ranges. For example, `*/15` in the minute field matches 0, 15, 30 and 45. A step larger than its range, such as `*/60` in the minute field, raises `INVALID_CRON`, because it is usually a mistake. Some cron tools accept such a step and match only the first value. The parser rejects names, aliases, seconds fields and Quartz syntax.

When both day fields start with a number, either field can match. For example, `0 0 1 * 1` matches the first of each month and every Monday. When either day field starts with `*`, both must match. Overlapping rules produce a single run per minute.

## Errors

Invalid fields, timestamps and counts raise `INVALID_CRON`, `INVALID_AFTER` and `INVALID_COUNT` respectively. The function raises `NO_MATCH` if it cannot find enough runs within one 400-year calendar cycle or before the end of year 9999. February 31 is one example.

## Runtime

This JavaScript job function uses no credentials or network calls. After publication, install it from the Community listing in Add Node.

## License

Apache 2.0. See [LICENSE](LICENSE).
