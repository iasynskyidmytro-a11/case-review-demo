// Not called during a build, so a build needs no settings. The check is in
// another file: this one is also compiled for the Edge runtime, which has no
// `process.exit`.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { stopUnlessConfigured } = await import("./instrumentation-node");
    stopUnlessConfigured();
  }
}
