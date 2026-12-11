import {
  createHmac,
  generateKeyPairSync,
  type KeyObject,
  sign,
} from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

const AUTHORITY = "https://login.microsoftonline.com";
const TOKEN_URL = `${AUTHORITY}/common/oauth2/v2.0/token`;
const KEYS_URL = `${AUTHORITY}/common/discovery/v2.0/keys`;
const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const ALEX = "aaaaaaaa-0000-4000-8000-000000000001";
const SAM = "aaaaaaaa-0000-4000-8000-000000000002";
const KEY_ID = "test-key";
const ACCESS_TOKEN = "made-up-access-token";
const SESSION_TOKEN = "better-auth.session_token";
const SESSION_DATA = "better-auth.session_data";

const microsoftKey = generateKeyPairSync("rsa", { modulusLength: 2048 });
const otherKey = generateKeyPairSync("rsa", { modulusLength: 2048 });

type Claims = Record<string, unknown>;
type SessionUser = { id: string; email: string; emailVerified: boolean };

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

// A claim set to undefined is left out of the token.
function claims(changes: Claims = {}): Claims {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: `${AUTHORITY}/${TENANT}/v2.0`,
    aud: env.microsoftClientId,
    sub: "made-up-subject",
    oid: ALEX,
    tid: TENANT,
    name: "Alex Example",
    email: "alex@example.test",
    iat: now - 300,
    exp: now + 3600,
    ...changes,
  };
}

function idToken(
  changes: Claims = {},
  key: KeyObject = microsoftKey.privateKey,
): string {
  const body = `${encode({ alg: "RS256", typ: "JWT", kid: KEY_ID })}.${encode(claims(changes))}`;
  const signature = sign("RSA-SHA256", Buffer.from(body), key);
  return `${body}.${signature.toString("base64url")}`;
}

// Signed with the public key as a shared secret: a verifier that takes the
// algorithm from the token would accept it.
function idTokenWithAnotherAlgorithm(): string {
  const body = `${encode({ alg: "HS256", typ: "JWT", kid: KEY_ID })}.${encode(claims())}`;
  const secret = microsoftKey.publicKey.export({ type: "spki", format: "pem" });
  const signature = createHmac("sha256", secret).update(body).digest();
  return `${body}.${signature.toString("base64url")}`;
}

let sentIdToken: string | undefined;
let keysCanBeFetched = true;
let asked: string[] = [];

function microsoft(input: RequestInfo | URL): Promise<Response> {
  const url = input instanceof Request ? input.url : input.toString();
  asked.push(url);
  if (url === TOKEN_URL) {
    return Promise.resolve(
      Response.json({
        token_type: "Bearer",
        access_token: ACCESS_TOKEN,
        expires_in: 3600,
        scope: "openid profile email",
        id_token: sentIdToken,
      }),
    );
  }
  if (url === KEYS_URL) {
    if (!keysCanBeFetched) {
      return Promise.reject(new Error("Microsoft cannot be reached"));
    }
    const key = microsoftKey.publicKey.export({ format: "jwk" });
    return Promise.resolve(
      Response.json({
        keys: [{ ...key, kid: KEY_ID, alg: "RS256", use: "sig" }],
      }),
    );
  }
  return Promise.reject(new Error(`Unexpected request to ${url}`));
}

// The library counts sign-in requests for the whole process, so every test
// comes from an address of its own.
let lastAddress = 0;
let address = "";

beforeEach(() => {
  lastAddress += 1;
  address = `198.51.100.${String(lastAddress)}`;
  sentIdToken = undefined;
  keysCanBeFetched = true;
  asked = [];
  vi.stubGlobal("fetch", microsoft);
});

function post(path: string, body: unknown, cookie = ""): Request {
  return new Request(`${env.authUrl}/api/auth${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: env.authUrl,
      "x-forwarded-for": address,
      cookie,
    },
    body: JSON.stringify(body),
  });
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0] ?? "")
    .filter((pair) => !pair.endsWith("="))
    .join("; ");
}

async function start(auth: Auth): Promise<{ url: URL; cookie: string }> {
  const response = await auth.handler(
    post("/sign-in/social", {
      provider: "microsoft",
      callbackURL: "/cases/demo",
    }),
  );
  const { url } = (await response.json()) as { url: string };
  return { url: new URL(url), cookie: cookiesOf(response) };
}

async function signIn(
  auth: Auth,
  token: string | undefined,
): Promise<Response> {
  sentIdToken = token;
  const { url, cookie } = await start(auth);
  const state = url.searchParams.get("state") ?? "";
  return auth.handler(
    new Request(
      `${env.authUrl}/api/auth/callback/microsoft?code=made-up-code&state=${encodeURIComponent(state)}`,
      { headers: { cookie, "x-forwarded-for": address } },
    ),
  );
}

async function userOf(auth: Auth, response: Response): Promise<SessionUser> {
  const found = await auth.handler(
    new Request(`${env.authUrl}/api/auth/get-session`, {
      headers: { cookie: cookiesOf(response) },
    }),
  );
  return ((await found.json()) as { user: SessionUser }).user;
}

function expectNoSession(response: Response): void {
  expect(cookiesOf(response)).not.toContain(SESSION_TOKEN);
  expect(cookiesOf(response)).not.toContain(SESSION_DATA);
}

describe("Microsoft sign-in", () => {
  it("asks for the name and the email only, with PKCE", async () => {
    const { url } = await start(createAuth(env));

    expect(url.origin + url.pathname).toBe(
      `${AUTHORITY}/common/oauth2/v2.0/authorize`,
    );
    expect(url.searchParams.get("scope")).toBe("openid profile email");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).not.toBeNull();
    expect(url.searchParams.get("client_id")).toBe(env.microsoftClientId);
    expect(url.searchParams.get("redirect_uri")).toBe(
      `${env.authUrl}/api/auth/callback/microsoft`,
    );
  });

  it("makes a session for an account with a valid ID token", async () => {
    const auth = createAuth(env);

    const response = await signIn(auth, idToken());

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/cases/demo");
    const headers = new Headers({ cookie: cookiesOf(response) });
    expect(await auth.getSession(headers)).toMatchObject({
      user: { name: "Alex Example", isDemoUser: false },
    });
    expect(asked).toEqual([TOKEN_URL, KEYS_URL]);
  });

  it.each([
    ["that has no email", undefined],
    ["whose email is empty", ""],
  ])(
    "signs in an account %s, under an address that cannot exist",
    async (_name, email) => {
      const auth = createAuth(env);

      const response = await signIn(auth, idToken({ email }));

      expect(await userOf(auth, response)).toMatchObject({
        email: `${ALEX}@no-email.microsoft.invalid`,
        emailVerified: false,
      });
    },
  );

  it("sends a visitor who cancelled at Microsoft back to the sign-in page", async () => {
    const auth = createAuth(env);
    const { url, cookie } = await start(auth);
    const state = url.searchParams.get("state") ?? "";

    const response = await auth.handler(
      new Request(
        `${env.authUrl}/api/auth/callback/microsoft?error=access_denied&state=${encodeURIComponent(state)}`,
        { headers: { cookie, "x-forwarded-for": address } },
      ),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      `${env.authUrl}/sign-in?error=access_denied`,
    );
    expectNoSession(response);
  });

  it("makes no session when the keys of Microsoft cannot be fetched", async () => {
    const auth = createAuth(env);
    keysCanBeFetched = false;

    const response = await signIn(auth, idToken());

    expect(asked).toEqual([TOKEN_URL, KEYS_URL]);
    expect(response.headers.get("location")).toContain("error=");
    expectNoSession(response);
  });
});

describe("a broken ID token", () => {
  const past = Math.floor(Date.now() / 1000) - 300;

  it.each<[string, () => string | undefined]>([
    ["signed with another key", () => idToken({}, otherKey.privateKey)],
    ["signed with another algorithm", idTokenWithAnotherAlgorithm],
    ["made for another app", () => idToken({ aud: "another-client-id" })],
    ["that has expired", () => idToken({ iat: past - 300, exp: past })],
    [
      "issued by another tenant than it names",
      () => idToken({ iss: `${AUTHORITY}/${OTHER_TENANT}/v2.0` }),
    ],
    [
      "issued by another service",
      () => idToken({ iss: `https://login.example.test/${TENANT}/v2.0` }),
    ],
    ["without iss", () => idToken({ iss: undefined })],
    ["without sub", () => idToken({ sub: undefined })],
    ["without aud", () => idToken({ aud: undefined })],
    ["without exp", () => idToken({ exp: undefined })],
    ["without iat", () => idToken({ iat: undefined })],
    ["without tid", () => idToken({ tid: undefined })],
    ["without oid", () => idToken({ oid: undefined })],
    ["that is missing", () => undefined],
  ])("refuses a token %s", async (_name, make) => {
    const auth = createAuth(env);

    const response = await signIn(auth, make());

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toContain("error=");
    expectNoSession(response);
  });
});

describe("other ways in", () => {
  it("does not take an ID token handed in by a client", async () => {
    const auth = createAuth(env);

    const response = await auth.handler(
      post("/sign-in/social", {
        provider: "microsoft",
        idToken: { token: idToken() },
      }),
    );

    expect(response.status).toBe(404);
    expectNoSession(response);
  });

  it("does not attach an account to a demo session by an ID token", async () => {
    const auth = createAuth(env);
    const demo = await auth.handler(post("/sign-in/anonymous", {}));

    const response = await auth.handler(
      post(
        "/link-social",
        { provider: "microsoft", idToken: { token: idToken() } },
        cookiesOf(demo),
      ),
    );

    expect(response.status).toBe(404);
  });
});

// What the library gives back when the signed-in user asks it for the tokens
// of the Microsoft account.
async function storedTokens(auth: Auth, response: Response): Promise<unknown> {
  const cookie = cookiesOf(response);
  const listed = await auth.handler(
    new Request(`${env.authUrl}/api/auth/list-accounts`, {
      headers: { cookie },
    }),
  );
  const accounts = (await listed.json()) as {
    id: string;
    providerId: string;
  }[];
  expect(accounts.map((account) => account.providerId)).toEqual(["microsoft"]);
  const asked = await auth.handler(
    post("/get-access-token", { accountId: accounts[0]?.id }, cookie),
  );
  expect(asked.status).toBe(200);
  return asked.json();
}

describe("the tokens of Microsoft", () => {
  it("are not kept in a cookie", async () => {
    const response = await signIn(createAuth(env), idToken());

    const names = response.headers
      .getSetCookie()
      .map((cookie) => cookie.split("=")[0] ?? "")
      .filter((name) => !name.includes("state"));
    expect(names.sort()).toEqual([SESSION_DATA, SESSION_TOKEN]);
  });

  it("are not kept in the record of the account, after the first sign-in or a later one", async () => {
    const auth = createAuth(env);

    const first = await signIn(auth, idToken());
    expect(await storedTokens(auth, first)).toEqual({
      accessToken: "",
      scopes: ["openid", "profile", "email"],
    });

    const later = await signIn(auth, idToken());
    expect(await storedTokens(auth, later)).toEqual({
      accessToken: "",
      scopes: ["openid", "profile", "email"],
    });
  });
});

describe("who the user is", () => {
  it("knows an account again by its id, whatever its email is now", async () => {
    const auth = createAuth(env);

    const first = await signIn(auth, idToken({ email: "alex@example.test" }));
    const second = await signIn(auth, idToken({ email: "new@example.test" }));

    expect((await userOf(auth, second)).id).toBe(
      (await userOf(auth, first)).id,
    );
  });

  it("gives two sessions of one account two different marks", async () => {
    const auth = createAuth(env);
    const markOf = async (response: Response) =>
      (await auth.getSession(new Headers({ cookie: cookiesOf(response) })))
        ?.mark;

    const first = await markOf(await signIn(auth, idToken()));
    const second = await markOf(await signIn(auth, idToken()));

    expect(first).toEqual(expect.any(String));
    expect(second).toEqual(expect.any(String));
    expect(second).not.toBe(first);
  });

  it("keeps two accounts apart", async () => {
    const auth = createAuth(env);

    const alex = await signIn(auth, idToken({ oid: ALEX, email: undefined }));
    const sam = await signIn(auth, idToken({ oid: SAM, email: undefined }));

    expect((await userOf(auth, sam)).id).not.toBe(
      (await userOf(auth, alex)).id,
    );
  });

  it("does not let a second account in on the email of the first", async () => {
    const auth = createAuth(env);
    const shared = { email: "shared@example.test", email_verified: true };
    await signIn(auth, idToken({ oid: ALEX, ...shared }));

    const response = await signIn(auth, idToken({ oid: SAM, ...shared }));

    expect(response.headers.get("location")).toContain("error=");
    expectNoSession(response);
  });

  it("never marks an email as confirmed", async () => {
    const auth = createAuth(env);

    const response = await signIn(auth, idToken({ email_verified: true }));

    expect((await userOf(auth, response)).emailVerified).toBe(false);
  });
});
