# Cron Export

This document describes the behavior of the scheduled treasury export endpoint
(`src/app/api/cron/export/route.ts`) and its supporting module
(`src/lib/cron-export.ts`).

## Destination email validation

`getTreasuryDestinationEmail()` resolves the export recipient from the
`TREASURY_EXPORT_EMAIL` environment variable. The value is validated before any
export is sent:

- **Empty / missing** — rejected with reason code `DESTINATION_EMAIL_MISSING`.
- **Malformed** — rejected with reason code `DESTINATION_EMAIL_INVALID` when the
  value is not a syntactically valid email address (e.g. missing `@`, missing
  domain, whitespace, or oversized input).
- **Multiple recipients** — rejected with reason code
  `DESTINATION_EMAIL_MULTIPLE` unless multi-recipient delivery is explicitly
  enabled via `TREASURY_EXPORT_ALLOW_MULTIPLE=true`. When allowed, each address
  is validated individually and the list is returned.

Validation errors are stable and documented so operators can diagnose
misconfiguration without leaking the raw address in logs. Addresses are masked
in log output according to the existing redaction policy.

## Last export result state

`getLastCronExportResult()` reports the outcome of the most recent cron export
run. It is exercised by automated tests covering:

- **Success** — the last result records a successful export with the recipient
  and timestamp.
- **Failure** — the last result records the failure reason code and does not
  report success.
- **Overlapping-run skip** — when a run is skipped because a previous run is
  still in flight, the last result reflects the skip without overwriting a
  prior successful result's payload.

## Contributor CSV streaming

`streamContributorsCsv()` in `src/lib/csv-export.ts` streams contributor rows
page by page and surfaces failures as `CsvExportError`. The stream is designed
so a partial export can never be mistaken for a complete one:

- **Mid-stream database failure** — if a query fails after the first page has
  already been written, the stream errors with `CsvExportError` instead of
  closing cleanly, so consumers never receive a truncated CSV that looks valid.
- **Client abort** — when the consumer cancels the stream, no further page
  queries are issued.
- **Slow consumer (backpressure)** — rows are pulled on demand, keeping memory
  bounded regardless of consumer speed.
- **Empty result** — when there are no contributors, the stream emits the CSV
  header only.

## Operator notes

- Set `TREASURY_EXPORT_EMAIL` to a single, valid inbox for the treasury export.
- Only set `TREASURY_EXPORT_ALLOW_MULTIPLE=true` when multiple recipients are
  intentionally required; each address is still validated.
- Existing auth, pause/freeze, and dry-run semantics are unchanged.

## Testing

Run the targeted tests for the cron export module:

```
npm test -- src/lib/cron-export
```

Run the targeted tests for the contributor CSV streaming module:

```
npm test -- src/lib/csv-export
```
