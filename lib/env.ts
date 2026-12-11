import "server-only";

export type Env = {
  authSecret: string;
  authUrl: string;
  microsoftClientId: string;
  microsoftClientSecret: string;
  demoUserEnabled: boolean;
  trustedIpHeader: string | undefined;
  // Not a secret: the page is given it. With none the mock answers.
  apiBaseUrl: string | undefined;
};

type Source = Readonly<Record<string, string | undefined>>;

const SECRET_MIN_LENGTH = 32;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// A message never repeats the value of a setting: the text ends up in logs.
export class ConfigurationError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(
      [
        "The configuration of the app is not valid:",
        ...problems.map((problem) => `- ${problem}`),
        "The settings are described in .env.example.",
      ].join("\n"),
    );
    this.name = "ConfigurationError";
    this.problems = problems;
  }
}

function read(source: Source, name: string): string | undefined {
  const value = source[name]?.trim();
  return value === undefined || value === "" ? undefined : value;
}

function checkAuthUrl(value: string): { origin: string } | { problem: string } {
  if (!URL.canParse(value)) {
    return { problem: "BETTER_AUTH_URL is not a valid URL." };
  }
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { problem: "BETTER_AUTH_URL must start with https:// or http://." };
  }
  const hasMore =
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== "" ||
    url.username !== "" ||
    url.password !== "";
  if (hasMore) {
    return {
      problem:
        "BETTER_AUTH_URL must be the address of the app and nothing more, like https://demo.example or http://localhost:3000.",
    };
  }
  // Over plain http the browser sends the session cookie unprotected.
  if (url.protocol === "http:" && !LOCAL_HOSTS.has(url.hostname)) {
    return {
      problem:
        "BETTER_AUTH_URL must use https. http is accepted for localhost only.",
    };
  }
  return { origin: url.origin };
}

// The client puts the path of a request straight after this address, and
// the browser sees all of it.
function checkApiBaseUrl(
  value: string,
): { base: string } | { problem: string } {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  const isPlain =
    url !== undefined &&
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.username === "" &&
    url.password === "" &&
    url.search === "" &&
    url.hash === "";
  if (!isPlain) {
    return {
      problem:
        "API_BASE_URL must be an address that starts with https:// or http:// and has no user name, password, query or fragment, like https://api.example/v1.",
    };
  }
  return { base: `${url.origin}${url.pathname.replace(/\/+$/, "")}` };
}

export function parseEnv(source: Source): Env {
  const problems: string[] = [];
  const required = (name: string): string => {
    const value = read(source, name);
    if (value === undefined) problems.push(`${name} is not set.`);
    return value ?? "";
  };

  const authSecret = required("BETTER_AUTH_SECRET");
  if (authSecret !== "" && authSecret.length < SECRET_MIN_LENGTH) {
    problems.push(
      `BETTER_AUTH_SECRET is too short: it needs at least ${String(SECRET_MIN_LENGTH)} characters.`,
    );
  }

  let authUrl = required("BETTER_AUTH_URL");
  if (authUrl !== "") {
    const checked = checkAuthUrl(authUrl);
    if ("problem" in checked) problems.push(checked.problem);
    else authUrl = checked.origin;
  }

  const microsoftClientId = required("MICROSOFT_CLIENT_ID");
  const microsoftClientSecret = required("MICROSOFT_CLIENT_SECRET");

  const demoUser = required("DEMO_USER_ENABLED");
  if (demoUser !== "" && demoUser !== "true" && demoUser !== "false") {
    problems.push("DEMO_USER_ENABLED must be true or false.");
  }

  const trustedIpHeader = read(source, "TRUSTED_IP_HEADER")?.toLowerCase();
  if (trustedIpHeader !== undefined && !/^[a-z0-9-]+$/.test(trustedIpHeader)) {
    problems.push("TRUSTED_IP_HEADER is not a valid header name.");
  }

  let apiBaseUrl = read(source, "API_BASE_URL");
  if (apiBaseUrl !== undefined) {
    const checked = checkApiBaseUrl(apiBaseUrl);
    if ("problem" in checked) problems.push(checked.problem);
    else apiBaseUrl = checked.base;
  }

  if (problems.length > 0) throw new ConfigurationError(problems);

  return {
    authSecret,
    authUrl,
    microsoftClientId,
    microsoftClientSecret,
    demoUserEnabled: demoUser === "true",
    trustedIpHeader,
    apiBaseUrl,
  };
}

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
