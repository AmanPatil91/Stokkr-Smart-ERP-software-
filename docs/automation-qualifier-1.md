# Bajaj Health Automation Challenge - Qualifier 1

This repo now includes an automated API validation runner for the qualifier document in [Automation Qualifier 1 - VIIT (1).pdf](C:\Users\patil\Downloads\Automation%20Qualifier%201%20-%20VIIT%20(1).pdf).

## What this covers

The script validates the user creation API from multiple angles:

- Happy path with unique user data
- Repeated happy path with another unique user
- Duplicate phone number
- Duplicate email
- Duplicate phone number plus duplicate email
- Missing `roll-number` header
- Missing required body fields
- Empty required string fields
- `null` values
- Invalid email format
- Wrong type for phone number
- Empty JSON body
- Malformed JSON
- Missing `Content-Type`
- Missing cookie
- Wrong HTTP method

## Run it

From [package.json](D:\stokkr 2\Stokkr-Smart-ERP-software-\package.json), use:

```bash
npm run qualifier:test -- --roll=YOUR_ROLL_NUMBER
```

You can also use an environment variable:

```bash
QUALIFIER_ROLL_NUMBER=YOUR_ROLL_NUMBER npm run qualifier:test
```

Optional flag:

```bash
npm run qualifier:test -- --roll=YOUR_ROLL_NUMBER --no-cookie
```

To focus only on negative and exploratory cases without retrying fresh user creation, use:

```bash
npm run qualifier:test -- --roll=YOUR_ROLL_NUMBER --insecure-tls --negative-only
```

If the endpoint fails with an SSL/TLS trust error in your environment, use:

```bash
npm run qualifier:test -- --roll=YOUR_ROLL_NUMBER --insecure-tls
```

## Output

The runner prints:

- Per-scenario PASS/FAIL lines
- Expected vs actual status codes
- A compact JSON-style summary for each scenario

## Observed behavior from a live trial run

A trial run against the real endpoint with `--roll=1 --insecure-tls` showed:

- Missing `roll-number` correctly returned `401`
- Missing required fields returned `400`
- Malformed JSON returned `400`
- Wrong HTTP method `GET` returned `404`
- Invalid email format returned `500`, which suggests a server-side validation bug
- Even apparently unique happy-path payloads returned `400` with an "already exists" message, so the duplicate-data scenarios could not be confirmed from that run

A later focused run with roll number `372041` and `--negative-only` triggered 59 edge/negative/exploratory cases in one batch. That run exposed multiple server-side weaknesses, including `500` responses for invalid email variants, `504 Gateway Time-out` for some wrong-type payloads, and `403 Forbidden` for XSS-like and SQL-like strings.

## Important note

The PDF explicitly says the `roll-number` header is required for credit. Without your real roll number, the script cannot produce a credit-worthy run for the authenticated scenarios.

The endpoint currently presents an untrusted certificate from this environment, which is why the runner supports the opt-in `--insecure-tls` flag for this qualifier.
