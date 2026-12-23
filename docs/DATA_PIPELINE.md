# Planned pipeline

1. Resolve approved city records to stable IDs. Store raw responses by provider, city and retrieval time. Retry timeouts, 429 and 5xx up to three times with exponential backoff and respect Retry-After. Surface permanent errors.
2. Convert snapshots to typed rows using the dictionary. Preserve nulls and quarantine malformed timestamps. Check latitude within ±90, longitude within ±180, humidity within 0–100 and nonnegative snow.
3. Verify unique keys and city references. Merge validated rows by key in one transaction. Replaying a snapshot must leave the same rows.
4. Fetch from the last successful instant per city with one interval of overlap for corrections. Backfill missing Christmas dates separately.
5. Run SQL, validate JSON against versioned contracts and replace files atomically. Publish UTC observation and generation times. Flag data older than the agreed refresh interval. Keep the last valid export on failure.
