import { QueryProvider } from "@/app/cases/query-provider";
import { SessionEnd } from "@/features/sign-in/session-end";
import { currentSession } from "@/lib/auth/session";

// The cache of API answers belongs to the pages behind the sign-in only.
// The end of the session is watched here and not in a page: this layout
// stays when a page gives way to its error page or cannot start the demo,
// and the session has to end then as well. Who may see a page is still
// checked by the page.
export default async function CasesLayout({ children }: LayoutProps<"/cases">) {
  const session = await currentSession();

  return (
    <QueryProvider>
      {session === null ? null : <SessionEnd endsInMs={session.endsInMs} />}
      {children}
    </QueryProvider>
  );
}
