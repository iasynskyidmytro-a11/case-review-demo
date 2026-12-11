import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInScreen } from "@/app/sign-in/sign-in-screen";
import { failureFromCallback } from "@/lib/auth/failure";
import { currentSession } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { DEMO_CASE_PATH } from "@/lib/routes";

export const metadata: Metadata = { title: "Sign in - Case Review Demo" };

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  if ((await currentSession()) !== null) redirect(DEMO_CASE_PATH);
  const { error } = await searchParams;

  return (
    <SignInScreen
      demoUserEnabled={getEnv().demoUserEnabled}
      failure={failureFromCallback(error)}
    />
  );
}
