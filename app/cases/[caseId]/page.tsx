import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SessionEnd } from "@/features/sign-in/session-end";
import { SignedInUser } from "@/features/sign-in/signed-in-user";
import { currentSession } from "@/lib/auth/session";
import { DEMO_CASE_ID, SIGN_IN_PATH } from "@/lib/routes";

export const metadata: Metadata = { title: "Demo case - Case Review Demo" };

export default async function CasePage({
  params,
}: PageProps<"/cases/[caseId]">) {
  const session = await currentSession();
  if (session === null) redirect(SIGN_IN_PATH);
  const { caseId } = await params;
  if (caseId !== DEMO_CASE_ID) notFound();

  return (
    <>
      <SessionEnd endsInMs={session.endsInMs} />
      <header className="border-b border-slate-300">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <p className="font-semibold">Case Review Demo</p>
          <SignedInUser name={session.user.name} />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-2xl font-semibold">Demo case</h1>
        <p className="mt-2 text-slate-700">
          You are signed in. The review points and the chat are not built yet.
        </p>
      </main>
    </>
  );
}
