# Automation Qualifier Results View

## Final Request Result

Latest request sent:

```bash
npm run qualifier:test -- --roll=372041 --insecure-tls --negative-only --only=compound-edge-probe
```

Latest result:

- Status: `400`
- Outcome: controlled validation failure
- Response message: `firstName has to be string.`

Interpretation:

- The final stacked request no longer crashes the API with `500`
- It still combines multiple edge conditions in one call
- The API rejects it through validation instead of server failure

## Current Coverage

Current automated suite size:

- Core scenarios: `6`
- Edge/negative/exploratory scenarios: `128`
- Total scenarios in suite: `134`

## Actual Requests Sent So Far

Requests already fired against the real API using roll number `372041`:

- Initial full run: `21` total requests
- Edge cases in that run: `19`
- Expanded negative-only run: `48`
- Wider negative-only run: `59`
- Full negative-only deep run: `94`
- Targeted follow-up run: `19`
- Compound probe attempts: `3`
- Additional focused improvement batch: `20`
- Shadow-key matrix probe: `1`

Cumulative requests sent:

- Edge-case requests sent: `263`
- Total requests sent including core requests: `265`

## Strongest Claim

You can safely say:

- I automated `128` distinct edge cases
- I executed `263` real edge-case API requests
- I found multiple server defects including `500`, `504`, and `403` behaviors

## Latest Single Probe

Latest single follow-up request:

```bash
npm run qualifier:test -- --roll=372041 --insecure-tls --negative-only --only=shadow-key-matrix-probe
```

Latest single follow-up result:

- New requests sent: `1`
- Status: `400`
- Response message: `Oh no, looks like this user already exists. Please try to play with the data you're sending and try to break the API.`

What it suggests:

- The API reached business-logic validation instead of crashing or being blocked by the gateway
- Canonical valid fields were still parsed well enough to avoid an immediate missing-field error
- Shadow keys with spacing/casing/type variations did not produce a cleaner validation message than the duplicate-style path

## Latest Improvement Batch

Latest focused improvement run:

```bash
npm run qualifier:test -- --roll=372041 --insecure-tls --negative-only --only=no-body-post,empty-raw-body,wrong-field-case-all-fields,snake-case-all-fields,trailing-space-field-keys,leading-space-field-keys,quoted-local-email,email-local-part-64,email-local-part-65,nonbreaking-space-first-name,slash-last-name,ampersand-last-name,null-byte-first-name,actual-form-urlencoded-body,actual-multipart-body,content-type-merge-patch-json,content-type-text-json,query-string-noise,query-string-field-shadow,cookie-valid-plus-extra
```

Latest focused improvement result:

- New requests sent: `20`
- Passed broad expectation: `18`
- Revealed additional `500` paths: `2`

Newly confirmed behaviors:

- Bodyless POST and empty raw body both return `400`
- Wrong field casing, snake_case keys, and spaced keys return `400`
- Real form-urlencoded and multipart bodies return `400`
- `application/merge-patch+json` and `text/json` are blocked with `403`
- Quoted local-part email is blocked with `403`
- Email local-part length `65` returns `500`
- Last names containing `/` or `&` return `500`
