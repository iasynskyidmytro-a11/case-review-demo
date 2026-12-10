import { ConfigurationError, getEnv } from "@/lib/env";

export function stopUnlessConfigured(): void {
  try {
    getEnv();
  } catch (error) {
    if (!(error instanceof ConfigurationError)) throw error;
    // Next.js only logs an error thrown here and then answers every request
    // with 500, so the process is stopped by hand.
    console.error(error.message);
    process.exit(1);
  }
}
