import { beforeEach, describe, expect, it, vi } from "vitest";

const secret = "unit-test-secret-0123456789-abcdefghijklmnop";

function stubSettings(overrides: Record<string, string> = {}): void {
  const settings = {
    BETTER_AUTH_SECRET: secret,
    BETTER_AUTH_URL: "http://localhost:3000",
    MICROSOFT_CLIENT_ID: "unit-test-client-id",
    MICROSOFT_CLIENT_SECRET: "unit-test-client-secret",
    DEMO_USER_ENABLED: "true",
    TRUSTED_IP_HEADER: "",
    API_BASE_URL: "",
    ...overrides,
  };
  for (const [name, value] of Object.entries(settings)) {
    vi.stubEnv(name, value);
  }
}

async function startServer(): Promise<{ exit: unknown[][]; printed: string }> {
  const exit = vi.spyOn(process, "exit").mockImplementation(() => {
    return undefined as never;
  });
  const print = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { register } = await import("@/instrumentation");

  await register();

  return {
    exit: exit.mock.calls,
    printed: print.mock.calls.map((call) => String(call[0])).join("\n"),
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
});

describe("the start of a server", () => {
  it("goes on when every setting is valid", async () => {
    stubSettings();

    const { exit, printed } = await startServer();

    expect(exit).toEqual([]);
    expect(printed).toBe("");
  });

  it("stops with the list of what is wrong when a setting is missing", async () => {
    stubSettings({ MICROSOFT_CLIENT_SECRET: "", DEMO_USER_ENABLED: "yes" });

    const { exit, printed } = await startServer();

    expect(exit).toEqual([[1]]);
    expect(printed).toContain("MICROSOFT_CLIENT_SECRET is not set.");
    expect(printed).toContain("DEMO_USER_ENABLED must be true or false.");
  });

  it("prints no value of a setting when it stops", async () => {
    stubSettings({ BETTER_AUTH_URL: "not-a-url" });

    const { exit, printed } = await startServer();

    expect(exit).toEqual([[1]]);
    expect(printed).not.toContain(secret);
    expect(printed).not.toContain("unit-test-client-secret");
    expect(printed).not.toContain("not-a-url");
  });

  it("reads no setting in a runtime that is not Node.js", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    stubSettings({ BETTER_AUTH_SECRET: "" });

    const { exit, printed } = await startServer();

    expect(exit).toEqual([]);
    expect(printed).toBe("");
  });
});
