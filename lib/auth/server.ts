import "server-only";
import { createHash } from "node:crypto";
import { betterAuth } from "better-auth";
import { anonymous } from "better-auth/plugins/anonymous";
import { microsoftProvider } from "@/lib/auth/microsoft";
import { type Env, getEnv } from "@/lib/env";
import { SIGN_IN_PATH } from "@/lib/routes";

const SESSION_SECONDS = 60 * 60 * 24;

export type CurrentSession = {
  // Counted at the moment of the check.
  endsInMs: number;
  // The same at every check of a session, different for every session, and
  // none of its secrets: a page may hold it.
  mark: string;
  user: { name: string; isDemoUser: boolean };
};

export type Auth = {
  handler: (request: Request) => Promise<Response>;
  getSession: (headers: Headers) => Promise<CurrentSession | null>;
};

const NO_TOKENS = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
};

export function createAuth(env: Env): Auth {
  const auth = betterAuth({
    secret: env.authSecret,
    baseURL: env.authUrl,
    telemetry: { enabled: false },
    // Otherwise a sign-in that did not work ends on a page of the library.
    onAPIError: { errorURL: `${env.authUrl}${SIGN_IN_PATH}` },
    socialProviders: { microsoft: microsoftProvider(env) },
    account: {
      // Without a database the library would keep the tokens of Microsoft
      // in a cookie.
      storeAccountCookie: false,
      // The library joins accounts by email; here an email proves nothing.
      accountLinking: { enabled: false },
    },
    databaseHooks: {
      account: {
        create: {
          before: (account) =>
            Promise.resolve({ data: { ...account, ...NO_TOKENS } }),
        },
        update: {
          before: (account) =>
            Promise.resolve({ data: { ...account, ...NO_TOKENS } }),
        },
      },
    },
    session: {
      expiresIn: SESSION_SECONDS,
      disableSessionRefresh: true,
      cookieCache: {
        // Encrypted, not only signed: the data holds the name and the email.
        strategy: "jwe",
        // Otherwise the cookies are sent again near the end of a session.
        refreshCache: false,
      },
    },
    // Otherwise off unless NODE_ENV is "production".
    rateLimit: { enabled: true },
    advanced: {
      // Otherwise the origin and CSRF checks are off when NODE_ENV is "test".
      disableOriginCheck: false,
      // Any client can send an address header; only the host's one is read.
      ipAddress:
        env.trustedIpHeader === undefined
          ? undefined
          : { ipAddressHeaders: [env.trustedIpHeader] },
    },
    plugins: env.demoUserEnabled
      ? [
          anonymous({
            emailDomainName: "demo-user.invalid",
            generateName: () => "Demo user",
          }),
        ]
      : [],
  });

  return {
    handler: auth.handler,
    async getSession(headers) {
      const found = await auth.api.getSession({ headers });
      if (found === null) return null;
      return {
        endsInMs: found.session.expiresAt.getTime() - Date.now(),
        mark: createHash("sha256").update(found.session.id).digest("base64url"),
        user: {
          name: found.user.name,
          isDemoUser:
            "isAnonymous" in found.user && found.user.isAnonymous === true,
        },
      };
    },
  };
}

let instance: Auth | undefined;

// Made on the first request: a build loads this file and has no settings.
export function getAuth(): Auth {
  instance ??= createAuth(getEnv());
  return instance;
}
