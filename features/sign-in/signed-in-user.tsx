"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/client";

export function SignedInUser({ name }: { name: string }) {
  const [state, setState] = useState<"idle" | "running" | "failed">("idle");

  function leave() {
    if (state === "running") return;
    setState("running");
    void signOut().then((done) => {
      // After a sign-out that worked the browser is already leaving.
      if (!done) setState("failed");
    });
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
      <p className="min-w-0 break-words text-sm font-medium">
        <span className="sr-only">Signed in as </span>
        {name.trim() === "" ? "Signed-in user" : name}
      </p>
      <Button variant="ghost" inactive={state === "running"} onClick={leave}>
        {state === "running" ? "Signing out..." : "Sign out"}
      </Button>
      {state === "failed" ? (
        <p
          role="alert"
          className="w-full rounded-lg bg-error-surface px-3 py-1 text-right text-sm text-error"
        >
          Sign-out did not work. Try again.
        </p>
      ) : null}
    </div>
  );
}
