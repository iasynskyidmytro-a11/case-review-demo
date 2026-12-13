import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ApiProvider } from "@/app/cases/api-provider";
import { CaseWorkspace } from "@/app/cases/case-workspace";
import { metadata as notFoundMetadata } from "@/app/not-found";
import { Brand } from "@/components/ui/brand";
import { CaseHeader } from "@/features/case/case-header";
import { Chat } from "@/features/chat/chat";
import { ChatSession } from "@/features/chat/chat-session";
import { DemoControls } from "@/features/demo-controls/demo-controls";
import { ReviewPoints } from "@/features/review-points/review-points";
import { ReviewProgress } from "@/features/review-points/review-progress";
import { SignedInUser } from "@/features/sign-in/signed-in-user";
import { currentSession } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { DEMO_CASE_ID, SIGN_IN_PATH } from "@/lib/routes";

// The title of this page stays in the tab when the page answers with the
// not-found page, so a case id that does not exist gets the title of that
// page here. The session comes first, as in the page: the answer that sends
// a visitor with no session to the sign-in page carries this title, and it
// must not say whether a case exists.
export async function generateMetadata({
  params,
}: PageProps<"/cases/[caseId]">): Promise<Metadata> {
  if ((await currentSession()) === null) return {};
  const { caseId } = await params;
  return caseId === DEMO_CASE_ID
    ? { title: "Demo case - Case Review Demo" }
    : notFoundMetadata;
}

export default async function CasePage({
  params,
}: PageProps<"/cases/[caseId]">) {
  const session = await currentSession();
  if (session === null) redirect(SIGN_IN_PATH);
  const { caseId } = await params;
  if (caseId !== DEMO_CASE_ID) notFound();
  const signedInUser = <SignedInUser name={session.user.name} />;

  return (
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
  );
}
