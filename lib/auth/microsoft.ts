import "server-only";
import { verifyProviderIdToken } from "better-auth/oauth2";
import { microsoft } from "better-auth/social-providers";
import type { Env } from "@/lib/env";

type MicrosoftOptions = Parameters<typeof microsoft>[0];

const NO_EMAIL_DOMAIN = "no-email.microsoft.invalid";

export function microsoftProvider(env: Env): MicrosoftOptions {
  const options: MicrosoftOptions = {
    clientId: env.microsoftClientId,
    clientSecret: env.microsoftClientSecret,
    tenantId: "common",
    // Without these two the library also asks for User.Read and
    // offline_access, and fetches the photo from Microsoft Graph.
    disableDefaultScope: true,
    disableProfilePhoto: true,
    scope: ["openid", "profile", "email"],
    // An email is never proof of who the user is, so it is never marked as
    // confirmed. An account with no email, or with an empty one, gets an
    // address that cannot exist, unique to the account.
    mapProfileToUser: (profile) => ({
      email: profile.email || `${profile.oid}@${NO_EMAIL_DOMAIN}`,
      emailVerified: false,
    }),
  };
  // The library's verifier refuses every token of a provider that has
  // `disableIdTokenSignIn`, so the check uses a provider of its own.
  const verifier = microsoft(options);

  return {
    ...options,
    // A client cannot hand in an ID token: the only way in is the code flow.
    disableIdTokenSignIn: true,
    // In the code flow the library reads the ID token without checking it.
    // Its own verifier does: signature, algorithm, audience, time, and an
    // issuer that names the tenant of the token.
    async getUserInfo(tokens) {
      if (tokens.idToken === undefined) return null;
      const genuine = await verifyProviderIdToken(verifier, tokens.idToken);
      return genuine ? verifier.getUserInfo(tokens) : null;
    },
  };
}
