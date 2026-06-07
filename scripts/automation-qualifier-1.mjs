import { writeFileSync } from "node:fs";

const endpoint =
  "https://createtestuser.in/automation-campus/disabled/create/user";

const rollNumber = getArgValue("--roll") ?? process.env.QUALIFIER_ROLL_NUMBER;
const shouldUseCookie = !process.argv.includes("--no-cookie");
const allowInsecureTls = process.argv.includes("--insecure-tls");
const runNegativeOnly = process.argv.includes("--negative-only");
const csvOutputPath = getArgValue("--csv-out");
const onlyScenarioIds = new Set(
  (getArgValue("--only") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
);

if (allowInsecureTls) {
  // The qualifier endpoint currently serves an untrusted TLS certificate in this environment.
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

if (!rollNumber) {
  console.error(
    "Missing roll number. Run with --roll=<your-roll-number> or set QUALIFIER_ROLL_NUMBER."
  );
  process.exit(1);
}

const state = {
  createdUsers: [],
  duplicateSource: null,
};

const coreScenarios = [
  {
    id: "happy-path-create-user",
    category: "core",
    description: "Create a user with a unique phone number and email.",
    buildRequest: () => ({ body: buildUserPayload("core-happy") }),
    evaluate: expectSuccess,
    afterResponse: rememberCreatedUser,
  },
  {
    id: "happy-path-second-user",
    category: "core",
    description: "Create a second unique user to prove repeatable success.",
    buildRequest: () => ({ body: buildUserPayload("core-second") }),
    evaluate: expectSuccess,
    afterResponse: rememberCreatedUser,
  },
  {
    id: "duplicate-phone-number",
    category: "core",
    description: "Reuse an existing phone number with a new email and expect 400.",
    buildRequest: () => {
      const source = getDuplicateSource();
      return {
        body: {
          ...buildUserPayload("dup-phone"),
          phoneNumber: source.phoneNumber,
        },
      };
    },
    evaluate: expectExactStatus(400),
  },
  {
    id: "duplicate-email",
    category: "core",
    description: "Reuse an existing email with a new phone number and expect 400.",
    buildRequest: () => {
      const source = getDuplicateSource();
      return {
        body: {
          ...buildUserPayload("dup-email"),
          emailId: source.emailId,
        },
      };
    },
    evaluate: expectExactStatus(400),
  },
  {
    id: "duplicate-phone-and-email",
    category: "core",
    description: "Reuse both phone number and email and expect 400.",
    buildRequest: () => ({ body: { ...getDuplicateSource() } }),
    evaluate: expectExactStatus(400),
  },
  {
    id: "missing-roll-number",
    category: "core",
    description: "Omit roll-number header and expect 401.",
    buildRequest: () => ({
      body: buildUserPayload("missing-roll"),
      omitRollNumber: true,
    }),
    evaluate: expectExactStatus(401),
  },
];

const validationScenarios = [
  {
    id: "missing-first-name",
    category: "validation",
    description: "Remove firstName and expect a client error.",
    buildRequest: () => {
      const { firstName, ...body } = buildUserPayload("missing-first-name");
      return { body };
    },
    evaluate: expectClientError,
  },
  {
    id: "missing-last-name",
    category: "validation",
    description: "Remove lastName and expect a client error.",
    buildRequest: () => {
      const { lastName, ...body } = buildUserPayload("missing-last-name");
      return { body };
    },
    evaluate: expectClientError,
  },
  {
    id: "missing-phone-number",
    category: "validation",
    description: "Remove phoneNumber and expect a client error.",
    buildRequest: () => {
      const { phoneNumber, ...body } = buildUserPayload("missing-phone");
      return { body };
    },
    evaluate: expectClientError,
  },
  {
    id: "missing-email-id",
    category: "validation",
    description: "Remove emailId and expect a client error.",
    buildRequest: () => {
      const { emailId, ...body } = buildUserPayload("missing-email");
      return { body };
    },
    evaluate: expectClientError,
  },
  {
    id: "empty-first-name",
    category: "validation",
    description: "Send an empty firstName and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("empty-first-name"),
        firstName: "",
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "empty-last-name",
    category: "validation",
    description: "Send an empty lastName and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("empty-last-name"),
        lastName: "",
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "null-phone-number",
    category: "validation",
    description: "Send phoneNumber as null and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("null-phone-number"),
        phoneNumber: null,
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "null-email-id",
    category: "validation",
    description: "Send emailId as null and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("null-email-id"),
        emailId: null,
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "invalid-email-format",
    category: "validation",
    description: "Send an invalid email format and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("invalid-email"),
        emailId: "not-an-email",
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "phone-number-as-string",
    category: "validation",
    description: "Send phoneNumber as a string and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-string"),
        phoneNumber: "9876543210",
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "empty-body",
    category: "validation",
    description: "Send an empty JSON object and expect a client error.",
    buildRequest: () => ({ body: {} }),
    evaluate: expectClientError,
  },
  {
    id: "malformed-json",
    category: "validation",
    description: "Send malformed JSON and expect a client error.",
    buildRequest: () => ({
      rawBody: '{"firstName":"BadJson",',
    }),
    evaluate: expectClientError,
  },
  {
    id: "empty-email-string",
    category: "validation",
    description: "Send emailId as an empty string and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("empty-email-string"),
        emailId: "",
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "whitespace-first-name",
    category: "validation",
    description: "Send only whitespace in firstName and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("whitespace-first-name"),
        firstName: "   ",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "whitespace-last-name",
    category: "validation",
    description: "Send only whitespace in lastName and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("whitespace-last-name"),
        lastName: "   ",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "whitespace-email",
    category: "validation",
    description: "Send only whitespace in emailId and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("whitespace-email"),
        emailId: "   ",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "empty-phone-string",
    category: "validation",
    description: "Send phoneNumber as an empty string and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("empty-phone-string"),
        phoneNumber: "",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "first-name-as-number",
    category: "validation",
    description: "Send firstName as a number and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("first-name-number"),
        firstName: 12345,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "last-name-as-boolean",
    category: "validation",
    description: "Send lastName as a boolean and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("last-name-boolean"),
        lastName: false,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-as-number",
    category: "validation",
    description: "Send emailId as a number and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-number"),
        emailId: 12345,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-as-boolean",
    category: "validation",
    description: "Send phoneNumber as a boolean and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-boolean"),
        phoneNumber: true,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "first-name-as-array",
    category: "validation",
    description: "Send firstName as an array and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("first-name-array"),
        firstName: ["A", "B"],
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "last-name-as-object",
    category: "validation",
    description: "Send lastName as an object and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("last-name-object"),
        lastName: { value: "Object" },
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-as-object",
    category: "validation",
    description: "Send emailId as an object and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-object"),
        emailId: { address: "bad@example.com" },
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-as-object",
    category: "validation",
    description: "Send phoneNumber as an object and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-object"),
        phoneNumber: { value: 9876543210 },
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-zero",
    category: "validation",
    description: "Send phoneNumber as zero and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-zero"),
        phoneNumber: 0,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-negative",
    category: "validation",
    description: "Send a negative phoneNumber and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-negative"),
        phoneNumber: -987654321,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-decimal",
    category: "validation",
    description: "Send a decimal phoneNumber and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-decimal"),
        phoneNumber: 98765.4321,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-too-short",
    category: "validation",
    description: "Send a short phoneNumber and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-short"),
        phoneNumber: 12345,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-too-long",
    category: "validation",
    description: "Send a long phoneNumber and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-long"),
        phoneNumber: 123456789012345,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "body-as-array",
    category: "validation",
    description: "Send the whole request body as an array and expect rejection.",
    buildRequest: () => ({
      rawBody: JSON.stringify([buildUserPayload("body-array")]),
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "body-as-null-literal",
    category: "validation",
    description: "Send the raw JSON literal null and expect rejection.",
    buildRequest: () => ({
      rawBody: "null",
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "body-as-string-literal",
    category: "validation",
    description: "Send the raw JSON literal string and expect rejection.",
    buildRequest: () => ({
      rawBody: '"just-a-string"',
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "body-as-number-literal",
    category: "validation",
    description: "Send the raw JSON literal number and expect rejection.",
    buildRequest: () => ({
      rawBody: "12345",
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "null-first-name",
    category: "validation",
    description: "Send firstName as null and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("null-first-name"),
        firstName: null,
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "null-last-name",
    category: "validation",
    description: "Send lastName as null and expect a client error.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("null-last-name"),
        lastName: null,
      },
    }),
    evaluate: expectClientError,
  },
  {
    id: "last-name-as-array",
    category: "validation",
    description: "Send lastName as an array and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("last-name-array"),
        lastName: ["X", "Y"],
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-as-array",
    category: "validation",
    description: "Send emailId as an array and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-array"),
        emailId: ["bad@example.com"],
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "body-as-boolean-literal",
    category: "validation",
    description: "Send the raw JSON literal boolean and expect rejection.",
    buildRequest: () => ({
      rawBody: "true",
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "body-as-whitespace",
    category: "validation",
    description: "Send a whitespace-only raw body and expect rejection.",
    buildRequest: () => ({
      rawBody: "   ",
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "xss-like-first-name",
    category: "validation",
    description: "Send a script-like string in firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("xss-first-name"),
        firstName: "<script>alert(1)</script>",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "sql-like-last-name",
    category: "validation",
    description: "Send an SQL-like string in lastName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("sql-last-name"),
        lastName: "' OR 1=1 --",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "unicode-first-name",
    category: "validation",
    description: "Send Unicode characters in firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("unicode-first-name"),
        firstName: "नाम测试",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "very-long-first-name",
    category: "validation",
    description: "Send an oversized firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("long-first-name"),
        firstName: "A".repeat(512),
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "very-long-email",
    category: "validation",
    description: "Send an oversized emailId and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("long-email"),
        emailId: `${"a".repeat(240)}@example.com`,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-missing-at",
    category: "validation",
    description: "Send an email without @ and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-missing-at"),
        emailId: "plainaddress.example.com",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-missing-local-part",
    category: "validation",
    description: "Send an email without a local part and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-missing-local"),
        emailId: "@example.com",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-missing-domain",
    category: "validation",
    description: "Send an email without a domain and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-missing-domain"),
        emailId: "user@",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-without-tld",
    category: "validation",
    description: "Send an email without a top-level domain and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-without-tld"),
        emailId: "user@example",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-double-dot",
    category: "validation",
    description: "Send an email with consecutive dots and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-double-dot"),
        emailId: "user..edge@example.com",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-with-space",
    category: "validation",
    description: "Send an email with embedded spaces and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-with-space"),
        emailId: "user name@example.com",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-leading-dot",
    category: "validation",
    description: "Send an email with a leading dot in the local part and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-leading-dot"),
        emailId: ".user@example.com",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-trailing-domain-dot",
    category: "validation",
    description: "Send an email with a trailing dot in the domain and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-trailing-dot"),
        emailId: "user@example.com.",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "email-plus-alias",
    category: "validation",
    description: "Send an email with a plus alias and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-plus-alias"),
        emailId: `auto.edge+plus.${Date.now()}@example.com`,
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "email-uppercase",
    category: "validation",
    description: "Send an uppercase email and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-uppercase"),
        emailId: `AUTO.UPPER.${Date.now()}@EXAMPLE.COM`,
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "unicode-email",
    category: "validation",
    description: "Send a Unicode email local part and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("unicode-email"),
        emailId: "नाम@example.com",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "first-name-length-30",
    category: "validation",
    description: "Send firstName with exactly 30 characters and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("first-name-30"),
        firstName: "A".repeat(30),
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "first-name-length-31",
    category: "validation",
    description: "Send firstName with 31 characters and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("first-name-31"),
        firstName: "A".repeat(31),
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "last-name-length-30",
    category: "validation",
    description: "Send lastName with exactly 30 characters and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("last-name-30"),
        lastName: "B".repeat(30),
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "last-name-length-31",
    category: "validation",
    description: "Send lastName with 31 characters and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("last-name-31"),
        lastName: "B".repeat(31),
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "apostrophe-last-name",
    category: "validation",
    description: "Send an apostrophe in lastName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("apostrophe-last-name"),
        lastName: "O'Connor",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "hyphenated-last-name",
    category: "validation",
    description: "Send a hyphenated lastName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("hyphenated-last-name"),
        lastName: "Doe-Smith",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "newline-first-name",
    category: "validation",
    description: "Send a newline in firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("newline-first-name"),
        firstName: "Line1\nLine2",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "tab-last-name",
    category: "validation",
    description: "Send a tab character in lastName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("tab-last-name"),
        lastName: "Tab\tName",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "emoji-first-name",
    category: "validation",
    description: "Send an emoji in firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("emoji-first-name"),
        firstName: "Edge😀",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "phone-number-safe-max",
    category: "validation",
    description: "Send a phoneNumber near the JavaScript safe integer limit and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-safe-max"),
        phoneNumber: 9007199254740991,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-string-spaced",
    category: "validation",
    description: "Send phoneNumber as a string with surrounding spaces and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-string-spaced"),
        phoneNumber: " 9876543210 ",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-string-plus-code",
    category: "validation",
    description: "Send phoneNumber as a string with country code and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-string-code"),
        phoneNumber: "+919876543210",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "phone-number-scientific-notation",
    category: "validation",
    description: "Send phoneNumber in scientific notation and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("phone-scientific"),
        phoneNumber: 9.123456789e9,
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "invalid-json-single-quotes",
    category: "validation",
    description: "Send JSON using single quotes and expect parse rejection.",
    buildRequest: () => ({
      rawBody: "{'firstName':'BadJson'}",
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "invalid-json-trailing-comma",
    category: "validation",
    description: "Send JSON with a trailing comma and expect parse rejection.",
    buildRequest: () => ({
      rawBody:
        '{"firstName":"Edge","lastName":"Case","phoneNumber":9123456789,"emailId":"edge@example.com",}',
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "duplicate-key-invalid-email",
    category: "validation",
    description: "Send duplicate emailId keys where the last value is invalid.",
    buildRequest: () => {
      const payload = buildUserPayload("dup-key-invalid-email");
      return {
        rawBody: `{"firstName":"${payload.firstName}","lastName":"${payload.lastName}","phoneNumber":${payload.phoneNumber},"emailId":"${payload.emailId}","emailId":"not-an-email"}`,
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "duplicate-key-invalid-phone",
    category: "validation",
    description: "Send duplicate phoneNumber keys where the last value is invalid.",
    buildRequest: () => {
      const payload = buildUserPayload("dup-key-invalid-phone");
      return {
        rawBody: `{"firstName":"${payload.firstName}","lastName":"${payload.lastName}","phoneNumber":${payload.phoneNumber},"phoneNumber":{"bad":1},"emailId":"${payload.emailId}"}`,
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "body-with-bom",
    category: "validation",
    description: "Send a JSON body prefixed with a BOM and observe parser behavior.",
    buildRequest: () => {
      const payload = buildUserPayload("body-with-bom");
      return {
        rawBody: `\uFEFF{"firstName":"${payload.firstName}","lastName":"${payload.lastName}","phoneNumber":${payload.phoneNumber},"emailId":"${payload.emailId}"}`,
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "first-name-length-29",
    category: "validation",
    description: "Send firstName with 29 characters and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("first-name-29"),
        firstName: "A".repeat(29),
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "last-name-length-29",
    category: "validation",
    description: "Send lastName with 29 characters and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("last-name-29"),
        lastName: "B".repeat(29),
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "apostrophe-first-name",
    category: "validation",
    description: "Send an apostrophe in firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("apostrophe-first-name"),
        firstName: "D'Art",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "name-with-space",
    category: "validation",
    description: "Send a space inside firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("name-with-space"),
        firstName: "Mary Jane",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "period-last-name",
    category: "validation",
    description: "Send a period in lastName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("period-last-name"),
        lastName: "St. John",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "alphanumeric-first-name",
    category: "validation",
    description: "Send digits inside firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("alphanumeric-first-name"),
        firstName: "User123",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "all-fields-null",
    category: "validation",
    description: "Send all fields as null and expect rejection.",
    buildRequest: () => ({
      body: {
        firstName: null,
        lastName: null,
        phoneNumber: null,
        emailId: null,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "all-fields-empty-string",
    category: "validation",
    description: "Send all fields as empty strings and expect rejection.",
    buildRequest: () => ({
      body: {
        firstName: "",
        lastName: "",
        phoneNumber: "",
        emailId: "",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "all-fields-wrong-types",
    category: "validation",
    description: "Send every field with the wrong JSON type and expect rejection.",
    buildRequest: () => ({
      body: {
        firstName: ["bad"],
        lastName: { bad: true },
        phoneNumber: ["123"],
        emailId: { bad: "mail" },
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "duplicate-key-email-invalid-then-valid",
    category: "validation",
    description: "Send duplicate emailId keys where the invalid value appears first and the valid one second.",
    buildRequest: () => {
      const payload = buildUserPayload("dup-email-invalid-valid");
      return {
        rawBody: `{"firstName":"${payload.firstName}","lastName":"${payload.lastName}","phoneNumber":${payload.phoneNumber},"emailId":"not-an-email","emailId":"${payload.emailId}"}`,
      };
    },
    evaluate: expectNotServerError,
  },
  {
    id: "duplicate-key-first-name-string-then-number",
    category: "validation",
    description: "Send duplicate firstName keys where the last value is a number.",
    buildRequest: () => {
      const payload = buildUserPayload("dup-first-name-num");
      return {
        rawBody: `{"firstName":"${payload.firstName}","firstName":123,"lastName":"${payload.lastName}","phoneNumber":${payload.phoneNumber},"emailId":"${payload.emailId}"}`,
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "json-with-leading-whitespace",
    category: "validation",
    description: "Send valid JSON preceded by whitespace and observe parser behavior.",
    buildRequest: () => {
      const payload = buildUserPayload("json-leading-space");
      return {
        rawBody: `   \n${JSON.stringify(payload)}`,
      };
    },
    evaluate: expectNotServerError,
  },
  {
    id: "compound-edge-probe",
    category: "validation",
    description: "Send one stacked request that combines duplicate keys, BOM, leading whitespace, extra fields, and header quirks while avoiding the known email 500 short-circuit.",
    buildRequest: () => {
      const payload = buildUserPayload("compound-edge-probe");
      return {
        rawBody: `\uFEFF \n{"firstName":"${payload.firstName}","firstName":123,"lastName":"BoundaryCaseName","phoneNumber":${payload.phoneNumber},"emailId":"not-an-email","emailId":"${payload.emailId}","metadata":{"source":"qualifier","kind":"compound"},"notes":"${"X".repeat(1024)}"}`,
        contentType: "application/json; charset=utf-8",
        headers: {
          Accept: "application/xml",
          Cookie: "foo=bar",
        },
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "no-body-post",
    category: "validation",
    description: "Send a POST request with no body at all and expect rejection.",
    buildRequest: () => ({
      method: "POST",
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "empty-raw-body",
    category: "validation",
    description: "Send an explicitly empty raw request body and expect rejection.",
    buildRequest: () => ({
      rawBody: "",
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "wrong-field-case-all-fields",
    category: "validation",
    description: "Change the casing of every expected field name and expect rejection.",
    buildRequest: () => {
      const payload = buildUserPayload("wrong-field-case");
      return {
        body: {
          FirstName: payload.firstName,
          LastName: payload.lastName,
          PhoneNumber: payload.phoneNumber,
          EmailId: payload.emailId,
        },
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "snake-case-all-fields",
    category: "validation",
    description: "Replace all canonical field names with snake_case versions and expect rejection.",
    buildRequest: () => {
      const payload = buildUserPayload("snake-case-fields");
      return {
        body: {
          first_name: payload.firstName,
          last_name: payload.lastName,
          phone_number: payload.phoneNumber,
          email_id: payload.emailId,
        },
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "trailing-space-field-keys",
    category: "validation",
    description: "Use expected field names with trailing spaces and expect rejection.",
    buildRequest: () => {
      const payload = buildUserPayload("trailing-space-keys");
      return {
        rawBody: `{"firstName ":"${payload.firstName}","lastName ":"${payload.lastName}","phoneNumber ":${payload.phoneNumber},"emailId ":"${payload.emailId}"}`,
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "leading-space-field-keys",
    category: "validation",
    description: "Use expected field names with leading spaces and expect rejection.",
    buildRequest: () => {
      const payload = buildUserPayload("leading-space-keys");
      return {
        rawBody: `{" firstName":"${payload.firstName}"," lastName":"${payload.lastName}"," phoneNumber":${payload.phoneNumber}," emailId":"${payload.emailId}"}`,
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "quoted-local-email",
    category: "validation",
    description: "Send an email with a quoted local part and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("quoted-local-email"),
        emailId: '"quoted.local"@example.com',
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "email-local-part-64",
    category: "validation",
    description: "Send an email with a 64-character local part and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-local-64"),
        emailId: `${"a".repeat(64)}@example.com`,
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "email-local-part-65",
    category: "validation",
    description: "Send an email with a 65-character local part and expect rejection.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("email-local-65"),
        emailId: `${"a".repeat(65)}@example.com`,
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "nonbreaking-space-first-name",
    category: "validation",
    description: "Send a non-breaking space in firstName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("nbsp-first-name"),
        firstName: "Mary\u00A0Jane",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "slash-last-name",
    category: "validation",
    description: "Send a slash in lastName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("slash-last-name"),
        lastName: "QA/Prod",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "ampersand-last-name",
    category: "validation",
    description: "Send an ampersand in lastName and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("ampersand-last-name"),
        lastName: "R&D",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "null-byte-first-name",
    category: "validation",
    description: "Send a null byte inside firstName and observe behavior.",
    buildRequest: () => {
      const payload = buildUserPayload("null-byte-first-name");
      return {
        rawBody: `{"firstName":"Null\\u0000Byte","lastName":"${payload.lastName}","phoneNumber":${payload.phoneNumber},"emailId":"${payload.emailId}"}`,
      };
    },
    evaluate: expectNonSuccess,
  },
  {
    id: "shadow-key-matrix-probe",
    category: "validation",
    description: "Send valid canonical fields plus shadow field variants with spacing, casing, wrong types, query shadows, and extra headers.",
    buildRequest: () => {
      const payload = buildUserPayload("shadow-key-matrix");
      return {
        url: `${endpoint}?firstName=queryShadow&emailId=query.shadow@example.com`,
        rawBody: `\uFEFF \n{"firstName":"${payload.firstName}","firstName ":"","FirstName":123,"lastName":"${payload.lastName}","lastName ":"Slash/Anders&Co","LastName":false,"phoneNumber":${payload.phoneNumber},"phoneNumber ":"bad","emailId":"${payload.emailId}","emailId ":"not-an-email","EmailId":["bad@example.com"],"metadata":{"source":"shadow-matrix","notes":"${"X".repeat(256)}"}}`,
        contentType: "application/json; charset=utf-8",
        headers: {
          Accept: "application/xml",
          Cookie: "isUserLoggedIn=true; foo=bar",
        },
      };
    },
    evaluate: expectAnyHttpResponse,
  },
];

const exploratoryScenarios = [
  {
    id: "missing-content-type",
    category: "exploratory",
    description: "Send a valid body without Content-Type to observe server behavior.",
    buildRequest: () => ({
      body: buildUserPayload("missing-content-type"),
      omitContentType: true,
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "missing-cookie",
    category: "exploratory",
    description: "Send a valid body without the cookie to see whether auth depends on it.",
    buildRequest: () => ({
      body: buildUserPayload("missing-cookie"),
      omitCookie: true,
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "wrong-http-method-get",
    category: "exploratory",
    description: "Call the endpoint using GET and expect a non-success response.",
    buildRequest: () => ({
      method: "GET",
      omitContentType: true,
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "empty-roll-number-header",
    category: "exploratory",
    description: "Send an empty roll-number header and expect rejection.",
    buildRequest: () => ({
      body: buildUserPayload("empty-roll-header"),
      headers: {
        "roll-number": "",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "whitespace-roll-number-header",
    category: "exploratory",
    description: "Send a whitespace roll-number header and expect rejection.",
    buildRequest: () => ({
      body: buildUserPayload("whitespace-roll-header"),
      headers: {
        "roll-number": "   ",
      },
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "wrong-roll-header-name",
    category: "exploratory",
    description: "Send rollnumber instead of roll-number and expect 401.",
    buildRequest: () => ({
      body: buildUserPayload("wrong-roll-header"),
      omitRollNumber: true,
      headers: {
        rollnumber: rollNumber,
      },
    }),
    evaluate: expectExactStatus(401),
  },
  {
    id: "extra-unexpected-field",
    category: "exploratory",
    description: "Send a valid-shaped body with an extra field and observe behavior.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("extra-field"),
        role: "admin",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "nested-extra-object-field",
    category: "exploratory",
    description: "Send a valid-shaped body with an unexpected nested object field.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("nested-extra-field"),
        metadata: {
          source: "qualifier",
          tags: ["edge-case"],
        },
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "content-type-text-plain",
    category: "exploratory",
    description: "Send JSON body with Content-Type text/plain and observe behavior.",
    buildRequest: () => ({
      rawBody: JSON.stringify(buildUserPayload("text-plain")),
      contentType: "text/plain",
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "content-type-form-urlencoded",
    category: "exploratory",
    description: "Send JSON body with form-urlencoded Content-Type and observe behavior.",
    buildRequest: () => ({
      rawBody: JSON.stringify(buildUserPayload("form-urlencoded")),
      contentType: "application/x-www-form-urlencoded",
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "content-type-json-charset",
    category: "exploratory",
    description: "Send JSON with Content-Type including charset and observe behavior.",
    buildRequest: () => ({
      rawBody: JSON.stringify(buildUserPayload("json-charset")),
      contentType: "application/json; charset=utf-8",
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "accept-header-xml",
    category: "exploratory",
    description: "Send Accept as application/xml and observe behavior.",
    buildRequest: () => ({
      body: buildUserPayload("accept-xml"),
      headers: {
        Accept: "application/xml",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "cookie-invalid-false",
    category: "exploratory",
    description: "Send an invalid auth cookie value and observe behavior.",
    buildRequest: () => ({
      body: buildUserPayload("cookie-false"),
      headers: {
        Cookie: "isUserLoggedIn=false",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "cookie-random-pair",
    category: "exploratory",
    description: "Send an unrelated cookie and observe behavior.",
    buildRequest: () => ({
      body: buildUserPayload("cookie-random"),
      headers: {
        Cookie: "foo=bar",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "oversized-extra-field",
    category: "exploratory",
    description: "Send a large unexpected field to probe request size handling.",
    buildRequest: () => ({
      body: {
        ...buildUserPayload("oversized-extra"),
        notes: "X".repeat(12000),
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "actual-form-urlencoded-body",
    category: "exploratory",
    description: "Send a real form-urlencoded payload instead of JSON and observe behavior.",
    buildRequest: () => {
      const payload = buildUserPayload("form-urlencoded-real");
      return {
        rawBody: new URLSearchParams({
          firstName: payload.firstName,
          lastName: payload.lastName,
          phoneNumber: String(payload.phoneNumber),
          emailId: payload.emailId,
        }).toString(),
        contentType: "application/x-www-form-urlencoded",
      };
    },
    evaluate: expectNotServerError,
  },
  {
    id: "actual-multipart-body",
    category: "exploratory",
    description: "Send a real multipart/form-data payload and observe behavior.",
    buildRequest: () => {
      const payload = buildUserPayload("multipart-real");
      const boundary = `----CodexBoundary${Date.now()}`;
      return {
        rawBody:
          `--${boundary}\r\nContent-Disposition: form-data; name="firstName"\r\n\r\n${payload.firstName}\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="lastName"\r\n\r\n${payload.lastName}\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="phoneNumber"\r\n\r\n${payload.phoneNumber}\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="emailId"\r\n\r\n${payload.emailId}\r\n` +
          `--${boundary}--\r\n`,
        contentType: `multipart/form-data; boundary=${boundary}`,
      };
    },
    evaluate: expectNotServerError,
  },
  {
    id: "content-type-merge-patch-json",
    category: "exploratory",
    description: "Send valid JSON with Content-Type application/merge-patch+json and observe behavior.",
    buildRequest: () => ({
      rawBody: JSON.stringify(buildUserPayload("merge-patch-json")),
      contentType: "application/merge-patch+json",
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "content-type-text-json",
    category: "exploratory",
    description: "Send valid JSON with Content-Type text/json and observe behavior.",
    buildRequest: () => ({
      rawBody: JSON.stringify(buildUserPayload("text-json")),
      contentType: "text/json",
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "query-string-noise",
    category: "exploratory",
    description: "Append harmless query parameters to the endpoint and observe behavior.",
    buildRequest: () => ({
      url: `${endpoint}?source=qualifier&mode=edge`,
      body: buildUserPayload("query-noise"),
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "query-string-field-shadow",
    category: "exploratory",
    description: "Append field-like query parameters and observe whether they affect validation.",
    buildRequest: () => ({
      url: `${endpoint}?firstName=Injected&emailId=shadow@example.com`,
      body: buildUserPayload("query-shadow"),
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "cookie-valid-plus-extra",
    category: "exploratory",
    description: "Send the expected cookie along with an extra cookie and observe behavior.",
    buildRequest: () => ({
      body: buildUserPayload("cookie-plus-extra"),
      headers: {
        Cookie: "isUserLoggedIn=true; foo=bar",
      },
    }),
    evaluate: expectNotServerError,
  },
  {
    id: "wrong-http-method-put",
    category: "exploratory",
    description: "Call the endpoint using PUT and expect a non-success response.",
    buildRequest: () => ({
      method: "PUT",
      body: buildUserPayload("wrong-method-put"),
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "wrong-http-method-patch",
    category: "exploratory",
    description: "Call the endpoint using PATCH and expect a non-success response.",
    buildRequest: () => ({
      method: "PATCH",
      body: buildUserPayload("wrong-method-patch"),
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "wrong-http-method-delete",
    category: "exploratory",
    description: "Call the endpoint using DELETE and expect a non-success response.",
    buildRequest: () => ({
      method: "DELETE",
      body: buildUserPayload("wrong-method-delete"),
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "wrong-http-method-head",
    category: "exploratory",
    description: "Call the endpoint using HEAD and expect a non-success response.",
    buildRequest: () => ({
      method: "HEAD",
      omitContentType: true,
    }),
    evaluate: expectNonSuccess,
  },
  {
    id: "wrong-http-method-options",
    category: "exploratory",
    description: "Call the endpoint using OPTIONS and expect a non-success response.",
    buildRequest: () => ({
      method: "OPTIONS",
      omitContentType: true,
    }),
    evaluate: expectNonSuccess,
  },
];

const scenarios = [
  ...(runNegativeOnly ? [] : coreScenarios),
  ...validationScenarios,
  ...exploratoryScenarios,
];

const selectedScenarios = onlyScenarioIds.size
  ? scenarios.filter((scenario) => onlyScenarioIds.has(scenario.id))
  : scenarios;

const results = [];

for (const scenario of selectedScenarios) {
  let request;

  try {
    request = scenario.buildRequest();
  } catch (error) {
    results.push({
      id: scenario.id,
      category: scenario.category,
      description: scenario.description,
      passed: false,
      expectation: error.message,
      status: 0,
      bodyPreview: "(not executed)",
    });

    console.log(`[FAIL] ${scenario.id} | ${error.message}`);
    continue;
  }

  const response = await callEndpoint(request);
  const outcome = scenario.evaluate(response);

  if (outcome.passed && typeof scenario.afterResponse === "function") {
    scenario.afterResponse(response, request);
  }

  results.push({
    id: scenario.id,
    category: scenario.category,
    description: scenario.description,
    passed: outcome.passed,
    expectation: outcome.expectation,
    status: response.status,
    bodyPreview: previewBody(response.bodyText),
  });

  const statusLabel = outcome.passed ? "PASS" : "FAIL";
  console.log(
    `[${statusLabel}] ${scenario.id} | expected ${outcome.expectation} | got ${response.status}`
  );
}

printSummary(results);
if (csvOutputPath) {
  writeCsv(results);
}
process.exit(results.every((result) => result.passed) ? 0 : 1);

function getArgValue(name) {
  const match = process.argv.find((arg) => arg.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : null;
}

function buildUserPayload(tag) {
  const seed = `${Date.now()}${Math.floor(Math.random() * 10000)}`;
  const phoneSuffix = seed.slice(-8);

  return {
    firstName: `Auto${sanitizeTag(tag)}`,
    lastName: `Case${sanitizeTag(tag)}`,
    phoneNumber: Number(`91${phoneSuffix}`),
    emailId: `auto.${sanitizeTag(tag)}.${seed}@example.com`,
  };
}

function sanitizeTag(value) {
  return value.replace(/[^a-z0-9]/gi, "").slice(0, 20);
}

function expectSuccess(response) {
  return {
    passed: response.status >= 200 && response.status < 300,
    expectation: "2xx success",
  };
}

function expectExactStatus(expectedStatus) {
  return (response) => ({
    passed: response.status === expectedStatus,
    expectation: `HTTP ${expectedStatus}`,
  });
}

function expectClientError(response) {
  return {
    passed: response.status >= 400 && response.status < 500,
    expectation: "4xx client error",
  };
}

function expectNotServerError(response) {
  return {
    passed: response.status < 500,
    expectation: "not a 5xx server error",
  };
}

function expectNonSuccess(response) {
  return {
    passed: response.status < 200 || response.status >= 300,
    expectation: "non-2xx response",
  };
}

function expectAnyHttpResponse(response) {
  return {
    passed: response.status > 0,
    expectation: "any HTTP response",
  };
}

function rememberCreatedUser(response, request) {
  if (!request.body) {
    return;
  }

  state.createdUsers.push(request.body);

  if (!state.duplicateSource) {
    state.duplicateSource = request.body;
  }
}

function getDuplicateSource() {
  if (!state.duplicateSource) {
    throw new Error("Duplicate tests require at least one successful user creation.");
  }

  return state.duplicateSource;
}

async function callEndpoint({
  url = endpoint,
  method = "POST",
  body,
  rawBody,
  omitRollNumber = false,
  omitContentType = false,
  omitCookie = false,
  contentType,
  headers: extraHeaders = {},
} = {}) {
  const headers = {};

  if (!omitRollNumber) {
    headers["roll-number"] = rollNumber;
  }

  if (!omitContentType && method !== "GET") {
    headers["Content-Type"] = contentType ?? "application/json";
  }

  if (!omitCookie && shouldUseCookie) {
    headers.Cookie = "isUserLoggedIn=true";
  }

  Object.assign(headers, extraHeaders);

  const requestInit = {
    method,
    headers,
  };

  if (method !== "GET") {
    if (typeof rawBody === "string") {
      requestInit.body = rawBody;
    } else if (body !== undefined) {
      requestInit.body = JSON.stringify(body);
    }
  }

  let response;

  try {
    response = await fetch(url, requestInit);
  } catch (error) {
    return {
      status: 0,
      bodyText: `NETWORK_ERROR: ${error.message}`,
    };
  }

  const bodyText = await response.text();

  return {
    status: response.status,
    bodyText,
  };
}

function previewBody(value) {
  if (!value) {
    return "(empty)";
  }

  return value.replace(/\s+/g, " ").trim().slice(0, 180);
}

function printSummary(allResults) {
  const passed = allResults.filter((result) => result.passed);
  const failed = allResults.filter((result) => !result.passed);

  console.log("\nSummary");
  console.log(`Passed: ${passed.length}`);
  console.log(`Failed: ${failed.length}`);
  console.log(`Total: ${allResults.length}`);

  console.log("\nDetailed results");
  for (const result of allResults) {
    console.log(
      JSON.stringify({
        id: result.id,
        category: result.category,
        passed: result.passed,
        status: result.status,
        expectation: result.expectation,
        bodyPreview: result.bodyPreview,
      })
    );
  }
}

function writeCsv(allResults) {
  const executedAt = new Date().toISOString();
  const rows = [
    [
      "executed_at",
      "roll_number",
      "negative_only",
      "scenario_id",
      "category",
      "description",
      "passed",
      "status",
      "expectation",
      "body_preview",
    ],
    ...allResults.map((result) => [
      executedAt,
      rollNumber,
      runNegativeOnly,
      result.id,
      result.category,
      result.description,
      result.passed,
      result.status,
      result.expectation,
      result.bodyPreview,
    ]),
  ];

  const csvText = rows
    .map((row) => row.map(csvEscape).join(","))
    .join("\n");

  writeFileSync(csvOutputPath, `${csvText}\n`, "utf8");
}

function csvEscape(value) {
  const stringValue = String(value ?? "");
  return `"${stringValue.replace(/"/g, '""')}"`;
}
