# Business Day Calculator

Use `addBusinessDays` to calculate a deadline or work backward from a due date. This JavaScript function runs as a Maestro job. It needs no credentials and makes no network requests.

## Example

A three-business-day deadline starting on Wednesday, December 23, skips the supplied Friday holiday, Saturday, and Sunday.

```json
{
  "startDate": "2026-12-23",
  "businessDays": 3,
  "holidays": ["2026-12-25"]
}
```

The result counts weekends and holidays separately.

```json
{
  "resultDate": "2026-12-29",
  "businessDaysAdded": 3,
  "weekendDaysSkipped": 2,
  "holidaysSkipped": 1
}
```

## Calendar rules

- Supply `startDate` and holiday dates as `YYYY-MM-DD` in years 0001 through 9999. The function uses UTC calendar dates so time zones and daylight saving changes do not shift the result.
- Set `businessDays` to an integer from -10000 through 10000. Counting starts the day after or before the start date. Zero returns the start date even on a weekend or holiday.
- Omit `weekendDays` for Saturday and Sunday. Supply up to six entries using 0 for Sunday through 6 for Saturday. For example, `[5, 6]` skips Friday and Saturday. Use `[]` for a seven-day workweek.
- Supply up to 1000 dates in `holidays`. No holidays are assumed. A duplicate holiday counts once. A holiday on a weekend counts only toward `weekendDaysSkipped`.

The input schema checks field types and limits, and the function repeats those checks. A `null` `holidays` or `weekendDays` passes the schema, and the function treats it as omitted. The function reports `INVALID_DATE` for impossible dates, `INVALID_OFFSET` for an invalid day count, `INVALID_WEEKEND` for an invalid workweek, `INVALID_HOLIDAYS` when `holidays` is not a list of up to 1000 dates, and `DATE_OUT_OF_RANGE` when the calculation leaves the supported years.

## License

[Apache License 2.0](LICENSE).
