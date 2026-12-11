import { describe, expect, it } from "vitest";
import { ConfigurationError, parseEnv } from "@/lib/env";

const secret = "unit-test-secret-0123456789-abcdefghij";
const clientSecret = "unit-test-client-secret-value";

const valid = {
  BETTER_AUTH_SECRET: secret,
  BETTER_AUTH_URL: "https://demo.example",
  MICROSOFT_CLIENT_ID: "unit-test-client-id",
  MICROSOFT_CLIENT_SECRET: clientSecret,
  DEMO_USER_ENABLED: "true",
};

function problemsOf(source: Record<string, string | undefined>): string[] {
  try {
    parseEnv(source);
  } catch (error) {
    if (error instanceof ConfigurationError) return [...error.problems];
    throw error;
  }
  return [];
}

describe("a valid configuration", () => {
  it("is read into typed settings", () => {
    expect(parseEnv(valid)).toEqual({
      authSecret: secret,
      authUrl: "https://demo.example",
      microsoftClientId: "unit-test-client-id",
      microsoftClientSecret: clientSecret,
      demoUserEnabled: true,
      trustedIpHeader: undefined,
      apiBaseUrl: undefined,
    });
  });

  it("reads the demo user switch as off when it says false", () => {
    expect(
      parseEnv({ ...valid, DEMO_USER_ENABLED: "false" }).demoUserEnabled,
    ).toBe(false);
  });

  it("accepts http for localhost, with a port", () => {
    expect(
      parseEnv({ ...valid, BETTER_AUTH_URL: "http://localhost:3000" }).authUrl,
    ).toBe("http://localhost:3000");
  });

  it("drops a slash at the end of the address", () => {
    expect(
      parseEnv({ ...valid, BETTER_AUTH_URL: "https://demo.example/" }).authUrl,
    ).toBe("https://demo.example");
  });

  it("takes the name of the address header in lower case", () => {
    expect(
      parseEnv({ ...valid, TRUSTED_IP_HEADER: "X-Real-IP" }).trustedIpHeader,
    ).toBe("x-real-ip");
  });

  it("treats an empty address header as not set", () => {
    expect(
      parseEnv({ ...valid, TRUSTED_IP_HEADER: "  " }).trustedIpHeader,
    ).toBeUndefined();
  });

  it.each([
    ["https://api.example/v1", "https://api.example/v1"],
    ["https://api.example/v1/", "https://api.example/v1"],
    ["https://api.example", "https://api.example"],
    ["http://localhost:4010/v1", "http://localhost:4010/v1"],
  ])("takes the address of an API %s as %s", (value, base) => {
    expect(parseEnv({ ...valid, API_BASE_URL: value }).apiBaseUrl).toBe(base);
  });

  it("treats an empty address of an API as not set", () => {
    expect(
      parseEnv({ ...valid, API_BASE_URL: "  " }).apiBaseUrl,
    ).toBeUndefined();
  });
});

describe("a setting that is missing", () => {
  it.each([
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "MICROSOFT_CLIENT_ID",
    "MICROSOFT_CLIENT_SECRET",
    "DEMO_USER_ENABLED",
  ])("%s is reported by its name", (name) => {
    expect(problemsOf({ ...valid, [name]: undefined })).toEqual([
      `${name} is not set.`,
    ]);
  });

  it("is reported when the value is only spaces", () => {
    expect(problemsOf({ ...valid, MICROSOFT_CLIENT_ID: "   " })).toEqual([
      "MICROSOFT_CLIENT_ID is not set.",
    ]);
  });

  it("is reported together with every other problem, not one at a time", () => {
    expect(problemsOf({})).toEqual([
      "BETTER_AUTH_SECRET is not set.",
      "BETTER_AUTH_URL is not set.",
      "MICROSOFT_CLIENT_ID is not set.",
      "MICROSOFT_CLIENT_SECRET is not set.",
      "DEMO_USER_ENABLED is not set.",
    ]);
  });

  it("has no value to fall back on: the demo user switch is not assumed", () => {
    expect(() => parseEnv({ ...valid, DEMO_USER_ENABLED: undefined })).toThrow(
      ConfigurationError,
    );
  });
});

describe("the address of the app", () => {
  it.each([
    ["not a URL", "demo.example"],
    ["another protocol", "ftp://demo.example"],
    ["a path", "https://demo.example/app"],
    ["a query", "https://demo.example/?a=1"],
    ["a user name and a password", "https://user:pass@demo.example"],
    ["http on a public host", "http://demo.example"],
  ])("is refused with %s", (_case, value) => {
    const problems = problemsOf({ ...valid, BETTER_AUTH_URL: value });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^BETTER_AUTH_URL /);
  });
});

describe("the secret", () => {
  it("is refused when it is shorter than 32 characters", () => {
    expect(
      problemsOf({ ...valid, BETTER_AUTH_SECRET: "a".repeat(31) }),
    ).toEqual([
      "BETTER_AUTH_SECRET is too short: it needs at least 32 characters.",
    ]);
  });

  it("is accepted at 32 characters", () => {
    expect(
      problemsOf({ ...valid, BETTER_AUTH_SECRET: "a".repeat(32) }),
    ).toEqual([]);
  });
});

describe("the demo user switch", () => {
  it.each(["1", "0", "yes", "no", "on", "TRUE", "False", "enabled"])(
    "refuses %s: only true and false are accepted",
    (value) => {
      expect(problemsOf({ ...valid, DEMO_USER_ENABLED: value })).toEqual([
        "DEMO_USER_ENABLED must be true or false.",
      ]);
    },
  );
});

describe("the name of the address header", () => {
  it.each(["x real ip", "x-real-ip:", "x_real_ip", "x-real-ip\r\nx: y"])(
    "refuses %j",
    (value) => {
      expect(problemsOf({ ...valid, TRUSTED_IP_HEADER: value })).toEqual([
        "TRUSTED_IP_HEADER is not a valid header name.",
      ]);
    },
  );
});

describe("the address of an API", () => {
  it.each([
    ["not a URL", "api.example/v1"],
    ["a path alone", "/v1"],
    ["another protocol", "ftp://api.example/v1"],
    ["a query", "https://api.example/v1?key=1"],
    ["a fragment", "https://api.example/v1#top"],
    ["a user name and a password", "https://user:pass@api.example/v1"],
  ])("is refused with %s", (_case, value) => {
    const problems = problemsOf({ ...valid, API_BASE_URL: value });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^API_BASE_URL /);
  });
});

describe("the error message", () => {
  it("names the settings and never repeats a value", () => {
    const shortSecret = "short-but-secret-value";
    const source = {
      BETTER_AUTH_SECRET: shortSecret,
      BETTER_AUTH_URL: "https://user:hidden-password@demo.example/path",
      MICROSOFT_CLIENT_ID: "unit-test-client-id",
      MICROSOFT_CLIENT_SECRET: clientSecret,
      DEMO_USER_ENABLED: "maybe-secret",
      TRUSTED_IP_HEADER: "bad header value",
      API_BASE_URL: "https://user:api-password@api.internal/v1?key=api-key",
    };

    let message = "";
    try {
      parseEnv(source);
    } catch (error) {
      message = String(error);
    }

    expect(message).toContain("BETTER_AUTH_SECRET is too short");
    expect(message).toContain(".env.example");
    for (const value of [
      shortSecret,
      "hidden-password",
      clientSecret,
      "maybe-secret",
      "bad header value",
      "demo.example/path",
      "api-password",
      "api-key",
      "api.internal",
    ]) {
      expect(message).not.toContain(value);
    }
  });
});
