import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ApiProvider } from "@/app/cases/api-provider";
import { CaseWorkspace } from "@/app/cases/case-workspace";
import { Brand } from "@/components/ui/brand";
import { CaseHeader } from "@/features/case/case-header";
import { Chat } from "@/features/chat/chat";
import { ChatSession } from "@/features/chat/chat-session";
import { DemoControls } from "@/features/demo-controls/demo-controls";
import { ReviewPoints } from "@/features/review-points/review-points";
import { ReviewProgress } from "@/features/review-points/review-progress";
import { SessionEnd } from "@/features/sign-in/session-end";
import { SignedInUser } from "@/features/sign-in/signed-in-user";
import { currentSession } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { DEMO_CASE_ID, SIGN_IN_PATH } from "@/lib/routes";

export const metadata: Metadata = { title: "Demo case - Case Review Demo" };

export default async function CasePage({
  params,
}: PageProps<"/cases/[caseId]">) {
  const session = await currentSession();
  if (session === null) redirect(SIGN_IN_PATH);
  const { caseId } = await params;
  if (caseId !== DEMO_CASE_ID) notFound();
  const signedInUser = <SignedInUser name={session.user.name} />;

  return (
    <>
      {/* Beside the provider and not inside it: the provider takes the page
          away when the demo cannot start, and the session has to end then
          as well. */}
      <SessionEnd endsInMs={session.endsInMs} />
      <ApiProvider
        apiBaseUrl={getEnv().apiBaseUrl}
        sessionMark={session.mark}
        signedInUser={signedInUser}
      >
        <div className="flex min-h-dvh flex-col lg:h-dvh">
          <header>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-brand px-4 py-2 text-on-brand lg:px-6">
              <p className="text-sm font-semibold">
                <Brand />
              </p>
              <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
                <DemoControls />
                {signedInUser}
              </div>
            </div>
            <div className="px-4 pt-4 lg:px-6">
              <div className="rounded-xl border border-line bg-surface px-5 py-4 shadow-xs">
                <CaseHeader
                  caseId={caseId}
                  progress={<ReviewProgress caseId={caseId} />}
                />
              </div>
            </div>
          </header>
          <ChatSession caseId={caseId}>
            <CaseWorkspace
              reviewPoints={<ReviewPoints caseId={caseId} />}
              chat={<Chat />}
            />
          </ChatSession>
        </div>
      </ApiProvider>
    </>
  );
}
