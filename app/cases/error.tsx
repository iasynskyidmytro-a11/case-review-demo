"use client";

import type { ErrorInfo } from "next/error";
import { ErrorPage } from "@/components/ui/error-page";
import { SignOutButton } from "@/features/sign-in/sign-out-button";

export default function CaseError({ retry }: ErrorInfo) {
  return (
    <ErrorPage retry={retry}>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-4">
        <p className="min-w-0 text-sm text-ink-secondary">
          If this message stays, sign out and sign in again.
        </p>
        <SignOutButton />
      </div>
    </ErrorPage>
  );
}
