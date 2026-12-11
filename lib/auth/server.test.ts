import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Auth, createAuth } from "@/lib/auth/server";
import type { Env } from "@/lib/env";

const env: Env = {
  authSecret: "unit-test-secret-0123456789-abcdefghijklmnop",
  authUrl: "http://localhost:3000",
  microsoftClientId: "unit-test-client-id",
  microsoftClientSecret: "unit-test-client-secret",
  demoUserEnabled: true,
  trustedIpHeader: undefined,
  apiBaseUrl: undefined,
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const SESSION_TOKEN = "better-auth.session_token";
const SESSION_DATA = "better-auth.session_data";

type RequestOptions = {
  cookie?: string;
  origin?: string | null;
  headers?: Record<string, string>;
};

// The library keeps its request counters for the whole process, not for one
// instance. Every test therefore comes from an address no other test uses.
let lastAddress = 0;
let address = "";

function newAddress(): string {
  lastAddress += 1;
  const high = String(Math.floor(lastAddress / 250));
  const low = String((lastAddress % 250) + 1);
  return `198.18.${high}.${low}`;
}

beforeEach(() => {
  address = newAddress();
});

// Requests that give no usable address share one counter, which cannot be
// kept apart by address. A test of it starts an hour after the one before,
// so each begins with an empty window, whatever the order.
let lastStart = Date.UTC(2030, 0, 1);

function useLaterClock(): void {
  lastStart += HOUR;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(lastStart);
}

function post(
  target: Env,
  path: string,
  options: RequestOptions = {},
): Request {
  const headers = new Headers({
    "content-type": "application/json",
    "x-forwarded-for": address,
    ...options.headers,
  });
  if (options.origin !== null) {
    headers.set("origin", options.origin ?? target.authUrl);
  }
  if (options.cookie !== undefined) headers.set("cookie", options.cookie);
  return new Request(`${target.authUrl}/api/auth${path}`, {
    method: "POST",
    headers,
    body: "{}",
  });
}

function getSessionOverHttp(auth: Auth, cookie: string): Promise<Response> {
  return auth.handler(
    new Request(`${env.authUrl}/api/auth/get-session`, { headers: { cookie } }),
  );
}

function setCookies(response: Response): Map<string, string> {
  return new Map(
    response.headers.getSetCookie().map((line) => {
      const pair = line.slice(0, line.indexOf(";"));
      const name = pair.slice(0, pair.indexOf("="));
      return [name, line] as const;
    }),
  );
}

function cookieHeader(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((line) => line.slice(0, line.indexOf(";")))
    .join("; ");
}

function only(cookie: string, name: string): string {
  return cookie
    .split("; ")
    .filter((pair) => pair.startsWith(`${name}=`))
    .join("; ");
}

function changed(cookie: string, name: string): string {
  return cookie
    .split("; ")
    .map((pair) => {
      if (!pair.startsWith(`${name}=`)) return pair;
      const at = name.length + 11;
      const other = pair.charAt(at) === "A" ? "B" : "A";
      return pair.slice(0, at) + other + pair.slice(at + 1);
    })
    .join("; ");
}

async function signInAsDemoUser(
  auth: Auth,
  target: Env = env,
): Promise<{ response: Response; cookie: string }> {
  const response = await auth.handler(post(target, "/sign-in/anonymous"));
  return { response, cookie: cookieHeader(response) };
}

function withCookie(cookie: string): Headers {
  return new Headers({ cookie });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("a demo session", () => {
  it("is made by the standard endpoint, with no name and no password", async () => {
    const { response } = await signInAsDemoUser(createAuth(env));

    expect(response.status).toBe(200);
    expect([...setCookies(response).keys()]).toEqual([
      SESSION_TOKEN,
      SESSION_DATA,
    ]);
  });

  it("lives in cookies that scripts cannot read and that last 24 hours", async () => {
    const { response } = await signInAsDemoUser(createAuth(env));

    for (const line of setCookies(response).values()) {
      expect(line).toContain("; HttpOnly");
      expect(line).toContain("; SameSite=Lax");
      expect(line).toContain("; Path=/");
      expect(line).toContain("; Max-Age=86400");
      expect(line).not.toContain("Secure");
    }
  });

  it("gets cookies that travel over https only when the app has an https address", async () => {
    const https = { ...env, authUrl: "https://demo.example" };
    const { response } = await signInAsDemoUser(createAuth(https), https);

    const cookies = setCookies(response);
    expect([...cookies.keys()]).toEqual([
      `__Secure-${SESSION_TOKEN}`,
      `__Secure-${SESSION_DATA}`,
    ]);
    for (const line of cookies.values()) {
      expect(line).toContain("; Secure");
      expect(line).toContain("; HttpOnly");
    }
  });

  it("keeps the session data encrypted, not only signed", async () => {
    const { cookie } = await signInAsDemoUser(createAuth(env));
    const pair = only(cookie, SESSION_DATA);
    const parts = decodeURIComponent(pair.slice(pair.indexOf("=") + 1)).split(
      ".",
    );
    const header: unknown = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8"),
    );
    const decoded = parts
      .map((part) => Buffer.from(part, "base64url").toString("latin1"))
      .join(" ");

    // The compact form of JWE has five parts and a header that names the
    // encryption. A cookie that is only signed has fewer, and its data can
    // be read after decoding.
    expect(parts).toHaveLength(5);
    expect(header).toMatchObject({ alg: "dir", enc: "A256CBC-HS512" });
    expect(decoded).not.toContain("Demo user");
    expect(decoded).not.toContain("demo-user.invalid");
  });
});

describe("checking a session on the server", () => {
  it("finds the demo user and the end of the session", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date("2026-03-02T09:00:00Z");
    vi.setSystemTime(start);
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);

    expect(await auth.getSession(withCookie(cookie))).toEqual({
      endsInMs: DAY,
      mark: expect.any(String) as string,
      user: { name: "Demo user", isDemoUser: true },
    });

    vi.setSystemTime(start.getTime() + 9 * HOUR);
    expect(await auth.getSession(withCookie(cookie))).toMatchObject({
      endsInMs: 15 * HOUR,
    });
  });

  it("finds nothing in a request without cookies", async () => {
    const auth = createAuth(env);

    expect(await auth.getSession(new Headers())).toBeNull();
    const response = await auth.handler(
      new Request(`${env.authUrl}/api/auth/get-session`),
    );
    expect(await response.text()).toBe("null");
  });

  it("finds nothing in cookies that were made up", async () => {
    const auth = createAuth(env);
    const madeUp = `${SESSION_TOKEN}=made-up.signature; ${SESSION_DATA}=made-up`;

    expect(await auth.getSession(withCookie(madeUp))).toBeNull();
  });

  it("refuses a session token that was changed", async () => {
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);
    const forged = changed(cookie, SESSION_TOKEN);

    expect(await auth.getSession(withCookie(forged))).toBeNull();
    expect(await createAuth(env).getSession(withCookie(forged))).toBeNull();
  });

  it("does not trust session data that was changed", async () => {
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);
    const forged = changed(cookie, SESSION_DATA);

    // A copy of the app with no record of the session has only the cookies
    // to go by, and refuses. The copy that made the session answers from
    // its record, not from the changed data.
    expect(await createAuth(env).getSession(withCookie(forged))).toBeNull();
    expect(await auth.getSession(withCookie(forged))).toMatchObject({
      user: { name: "Demo user", isDemoUser: true },
    });
  });

  it("refuses the session data without the session token", async () => {
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);
    const dataOnly = only(cookie, SESSION_DATA);

    expect(await auth.getSession(withCookie(dataOnly))).toBeNull();
    expect(await createAuth(env).getSession(withCookie(dataOnly))).toBeNull();
  });

  it("refuses the session token without the session data on a copy that did not make the session", async () => {
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);
    const tokenOnly = only(cookie, SESSION_TOKEN);

    expect(await createAuth(env).getSession(withCookie(tokenOnly))).toBeNull();
    // The copy that made the session finds it by the signed token in its
    // own records, which live until the process restarts.
    expect(await auth.getSession(withCookie(tokenOnly))).not.toBeNull();
  });

  it("accepts the session on another copy of the app that has the same secret", async () => {
    const { cookie } = await signInAsDemoUser(createAuth(env));

    expect(await createAuth(env).getSession(withCookie(cookie))).toMatchObject({
      user: { name: "Demo user", isDemoUser: true },
    });
  });

  it("refuses the session on a copy of the app that has another secret", async () => {
    const { cookie } = await signInAsDemoUser(createAuth(env));
    const other = createAuth({
      ...env,
      authSecret: "another-secret-0123456789-abcdefghijklmnopq",
    });

    expect(await other.getSession(withCookie(cookie))).toBeNull();
  });
});

describe("the mark of a session", () => {
  it("is the same at every check of the session: later, by one cookie, and on another copy of the app", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.UTC(2026, 2, 2, 9);
    vi.setSystemTime(start);
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);
    const markOf = async (from: Auth, sent: string) =>
      (await from.getSession(withCookie(sent)))?.mark;

    const mark = await markOf(auth, cookie);
    vi.setSystemTime(start + 23 * HOUR);

    expect(mark).toMatch(/^[\w-]{43}$/);
    expect(await markOf(auth, cookie)).toBe(mark);
    expect(await markOf(auth, only(cookie, SESSION_TOKEN))).toBe(mark);
    expect(await markOf(createAuth(env), cookie)).toBe(mark);
  });

  it("is different for every session, also for two that start in the same millisecond", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 2, 2, 9));
    const auth = createAuth(env);
    const marks = new Set<string | undefined>();

    for (let session = 0; session < 3; session += 1) {
      const { cookie } = await signInAsDemoUser(auth);
      marks.add((await auth.getSession(withCookie(cookie)))?.mark);
    }

    expect(marks.size).toBe(3);
    expect(marks).not.toContain(undefined);
  });

  it("is none of the secrets of the session and nothing about the user", async () => {
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);
    const mark = (await auth.getSession(withCookie(cookie)))?.mark ?? "";
    const response = await getSessionOverHttp(auth, cookie);
    const known = (await response.json()) as {
      session: { id: string; token: string; userId: string };
    };

    expect(mark).not.toBe("");
    expect(decodeURIComponent(cookie)).not.toContain(mark);
    expect(JSON.stringify(known)).not.toContain(mark);
    for (const secret of [
      known.session.id,
      known.session.token,
      known.session.userId,
    ]) {
      expect(secret.length).toBeGreaterThan(8);
      expect(mark).not.toContain(secret);
    }
  });
});

describe("the lifetime of a session", () => {
  it("ends 24 hours after the sign-in, on every copy of the app", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date("2026-03-02T09:00:00Z");
    vi.setSystemTime(start);
    const auth = createAuth(env);
    const other = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);

    vi.setSystemTime(start.getTime() + DAY - 1000);
    expect(await auth.getSession(withCookie(cookie))).not.toBeNull();
    expect(await other.getSession(withCookie(cookie))).not.toBeNull();

    vi.setSystemTime(start.getTime() + DAY + 1000);
    expect(await auth.getSession(withCookie(cookie))).toBeNull();
    expect(await other.getSession(withCookie(cookie))).toBeNull();
  });

  it("is not made longer by using the session", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date("2026-03-02T09:00:00Z");
    vi.setSystemTime(start);
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);
    const end = new Date(start.getTime() + DAY).toISOString();

    for (const hours of [1, 12, 20, 23.9]) {
      vi.setSystemTime(start.getTime() + hours * HOUR);
      const response = await getSessionOverHttp(auth, cookie);
      const body = (await response.json()) as {
        session: { expiresAt: string };
      };

      expect(body.session.expiresAt).toBe(end);
      expect(response.headers.getSetCookie()).toEqual([]);
    }

    vi.setSystemTime(start.getTime() + DAY + 1000);
    expect(await auth.getSession(withCookie(cookie))).toBeNull();
  });
});

describe("signing out", () => {
  it("empties the two session cookies in the browser", async () => {
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);

    const response = await auth.handler(post(env, "/sign-out", { cookie }));

    expect(response.status).toBe(200);
    const cookies = setCookies(response);
    expect(cookies.get(SESSION_TOKEN)).toContain(`${SESSION_TOKEN}=;`);
    expect(cookies.get(SESSION_TOKEN)).toContain("Max-Age=0");
    expect(cookies.get(SESSION_DATA)).toContain(`${SESSION_DATA}=;`);
    expect(cookies.get(SESSION_DATA)).toContain("Max-Age=0");
  });

  it("leaves a copy of the cookies made earlier valid until the 24 hours are over", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date("2026-03-02T09:00:00Z");
    vi.setSystemTime(start);
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);
    await auth.handler(post(env, "/sign-out", { cookie }));

    // The limit that the plan accepts: with no session store on the server
    // a session cannot be ended early, only left to run out.
    expect(await auth.getSession(withCookie(cookie))).not.toBeNull();

    vi.setSystemTime(start.getTime() + DAY + 1000);
    expect(await auth.getSession(withCookie(cookie))).toBeNull();
  });
});

describe("the demo user switch", () => {
  it("when it is off, the address that makes a demo session does not exist", async () => {
    const off = { ...env, demoUserEnabled: false };
    const auth = createAuth(off);

    const response = await auth.handler(post(off, "/sign-in/anonymous"));

    expect(response.status).toBe(404);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("when it is off, the rest of the sign-in endpoints still answer", async () => {
    const off = { ...env, demoUserEnabled: false };
    const response = await createAuth(off).handler(
      new Request(`${off.authUrl}/api/auth/ok`),
    );

    expect(response.status).toBe(200);
  });
});

describe("the limit on sign-in requests", () => {
  it("lets three requests from one address through in ten seconds and refuses the fourth", async () => {
    const auth = createAuth(env);
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      statuses.push((await signInAsDemoUser(auth)).response.status);
    }

    const { response } = await signInAsDemoUser(auth);

    expect(statuses).toEqual([200, 200, 200]);
    expect(response.status).toBe(429);
    expect(response.headers.get("x-retry-after")).toBe("10");
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("counts every address on its own", async () => {
    const auth = createAuth(env);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await signInAsDemoUser(auth);
    }

    const response = await auth.handler(
      post(env, "/sign-in/anonymous", {
        headers: { "x-forwarded-for": newAddress() },
      }),
    );

    expect(response.status).toBe(200);
  });

  it("counts for the whole process, whichever instance answers", async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await signInAsDemoUser(createAuth(env));
    }

    const { response } = await signInAsDemoUser(createAuth(env));

    expect(response.status).toBe(429);
  });

  it("lets the address in again when the ten seconds are over", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date("2026-03-02T09:00:00Z");
    vi.setSystemTime(start);
    const auth = createAuth(env);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await signInAsDemoUser(auth);
    }

    vi.setSystemTime(start.getTime() + 11_000);

    expect((await signInAsDemoUser(auth)).response.status).toBe(200);
  });

  it("reads the address from the header the host sets, and from no other", async () => {
    const trusted = { ...env, trustedIpHeader: "x-real-ip" };
    const auth = createAuth(trusted);
    const from = (realIp: string, forwardedFor: string) =>
      auth.handler(
        post(trusted, "/sign-in/anonymous", {
          headers: { "x-real-ip": realIp, "x-forwarded-for": forwardedFor },
        }),
      );

    const visitor = newAddress();
    const oneVisitor: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const forged = `198.51.100.${String(attempt)}`;
      oneVisitor.push((await from(visitor, forged)).status);
    }
    const otherVisitor = await from(newAddress(), "198.51.100.0");

    expect(oneVisitor).toEqual([200, 200, 200, 429]);
    expect(otherVisitor.status).toBe(200);
  });

  it("stays on, with one counter for everybody, when the header the host should set is missing", async () => {
    useLaterClock();
    const trusted = { ...env, trustedIpHeader: "x-real-ip" };
    const auth = createAuth(trusted);
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await auth.handler(
        post(trusted, "/sign-in/anonymous", {
          headers: { "x-forwarded-for": newAddress() },
        }),
      );
      statuses.push(response.status);
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  it("stays on, with the same one counter, when that header holds no valid address", async () => {
    useLaterClock();
    const trusted = { ...env, trustedIpHeader: "x-real-ip" };
    const auth = createAuth(trusted);
    const notAddresses = [
      "not-an-address",
      "999.999.999.999",
      "203.0.113.5, 198.51.100.7",
      "",
    ];
    const statuses: number[] = [];
    for (const value of notAddresses) {
      const response = await auth.handler(
        post(trusted, "/sign-in/anonymous", {
          headers: {
            "x-real-ip": value,
            "x-forwarded-for": newAddress(),
            "cf-connecting-ip": newAddress(),
            forwarded: `for=${newAddress()}`,
          },
        }),
      );
      statuses.push(response.status);
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});

describe("a request that comes from another site", () => {
  it("cannot make a session", async () => {
    const response = await createAuth(env).handler(
      post(env, "/sign-in/anonymous", { origin: "https://other.example" }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("cannot sign a user out", async () => {
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);

    const response = await auth.handler(
      post(env, "/sign-out", { cookie, origin: "https://other.example" }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("is refused when it carries cookies and does not say where it comes from", async () => {
    const auth = createAuth(env);
    const { cookie } = await signInAsDemoUser(auth);

    const response = await auth.handler(
      post(env, "/sign-out", { cookie, origin: null }),
    );

    expect(response.status).toBe(403);
  });

  it("cannot make a session with a form posted from another site, even with no origin to check", async () => {
    const response = await createAuth(env).handler(
      post(env, "/sign-in/anonymous", {
        origin: null,
        headers: {
          "sec-fetch-site": "cross-site",
          "sec-fetch-mode": "navigate",
          "sec-fetch-dest": "document",
        },
      }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("is let through when the browser says it comes from a page of the app", async () => {
    const response = await createAuth(env).handler(
      post(env, "/sign-in/anonymous", {
        headers: {
          "sec-fetch-site": "same-origin",
          "sec-fetch-mode": "cors",
          "sec-fetch-dest": "empty",
        },
      }),
    );

    expect(response.status).toBe(200);
  });
});

describe("other ways to sign in", () => {
  it.each(["/sign-in/email", "/sign-up/email"])(
    "%s is switched off",
    async (path) => {
      const response = await createAuth(env).handler(
        new Request(`${env.authUrl}/api/auth${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: env.authUrl,
            "x-forwarded-for": address,
          },
          body: JSON.stringify({
            name: "Somebody",
            email: "somebody@demo.example",
            password: "a-long-enough-password",
          }),
        }),
      );

      expect(response.status).toBe(400);
      expect(response.headers.getSetCookie()).toEqual([]);
    },
  );
});

describe("the instance the app itself uses", () => {
  // Every setting is given a value, the optional ones too, so that nothing
  // is read from the environment of the computer the tests run on.
  function stubSettings(overrides: Record<string, string> = {}): void {
    const settings = {
      BETTER_AUTH_SECRET: env.authSecret,
      BETTER_AUTH_URL: env.authUrl,
      MICROSOFT_CLIENT_ID: env.microsoftClientId,
      MICROSOFT_CLIENT_SECRET: env.microsoftClientSecret,
      DEMO_USER_ENABLED: "false",
      TRUSTED_IP_HEADER: "",
      API_BASE_URL: "",
      ...overrides,
    };
    for (const [name, value] of Object.entries(settings)) {
      vi.stubEnv(name, value);
    }
  }

  it("is built once, from the environment", async () => {
    stubSettings();
    vi.resetModules();
    const { getAuth } = await import("@/lib/auth/server");

    const response = await getAuth().handler(
      new Request(`${env.authUrl}/api/auth/ok`),
    );

    expect(response.status).toBe(200);
    expect(getAuth()).toBe(getAuth());
  });

  it("is not built from an environment that is not valid", async () => {
    stubSettings({ BETTER_AUTH_SECRET: "" });
    vi.resetModules();
    const { getAuth } = await import("@/lib/auth/server");

    expect(() => getAuth()).toThrow(
      /^The configuration of the app is not valid:\n- BETTER_AUTH_SECRET is not set\.\nThe settings/,
    );
  });
});
