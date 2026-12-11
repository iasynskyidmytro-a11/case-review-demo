"use client";

import { SignInEntry } from "@/features/sign-in/sign-in-form";
import { signInAsDemoUser } from "@/lib/auth/client";

export function DemoUserEntry() {
  return (
    <SignInEntry id="demo-user" signIn={signInAsDemoUser} variant="secondary">
      Continue as demo user
    </SignInEntry>
  );
}
