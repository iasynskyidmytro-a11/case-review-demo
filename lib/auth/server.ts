import "server-only";
import { betterAuth } from "better-auth";
import { anonymous } from "better-auth/plugins/anonymous";
import { type Env, getEnv } from "@/lib/env";

const SESSION_SECONDS = 60 * 60 * 24;

export type CurrentSession = {
  expiresAt: Date;
  user: { name: string; isDemoUser: boolean };
};

export type Auth = {
  handler: (request: Request) => Promise<Response>;
  getSession: (headers: Headers) => Promise<CurrentSession | null>;
};

export function createAuth(env: Env): Auth {
  const auth = betterAuth({
    secret: env.authSecret,
    baseURL: env.authUrl,
    telemetry: { enabled: false },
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
        expiresAt: found.session.expiresAt,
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
