# ABA Routing Number Validator

Use `validateRoutingNumber` to catch data entry errors in US routing numbers before a workflow continues. Pass `routingNumber` as text to preserve leading zeros. The function rejects spaces and punctuation.

## Example

Input

```json
{ "routingNumber": "012345672" }
```

Output

```json
{ "valid": true, "reason": "OK" }
```

## Results

| Reason             | Meaning                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `OK`               | The number passes all four checks.                                                          |
| `INVALID_FORMAT`   | The string must contain exactly nine ASCII digits.                                          |
| `ALL_ZEROS`        | All nine digits are zero.                                                                   |
| `INVALID_PREFIX`   | The first two digits are not a Federal Reserve prefix: 00 to 12, 21 to 32, 61 to 72 or 80.  |
| `INVALID_CHECKSUM` | The weighted sum of the digits, using repeating weights 3, 7 and 1, is not divisible by 10. |

Only `OK` returns `valid: true`. A passing result does not establish that the routing number is assigned, that a bank account exists or that a payment will succeed.

This JavaScript function runs as a job. It needs no credentials and makes no network calls.

## License

[Apache License 2.0](LICENSE)
