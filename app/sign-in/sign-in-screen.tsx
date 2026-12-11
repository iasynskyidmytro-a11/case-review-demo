import { DemoUserEntry } from "@/features/sign-in/demo-user/demo-user-entry";
import { SignInForm } from "@/features/sign-in/sign-in-form";
import type { SignInFailure } from "@/lib/auth/failure";

type SignInScreenProps = {
  demoUserEnabled: boolean;
  failure: SignInFailure | null;
};

export function SignInScreen({ demoUserEnabled, failure }: SignInScreenProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <h1 className="text-2xl font-semibold">Case Review Demo</h1>
      <p className="mt-2 text-slate-700">Sign in to open the demo case.</p>

      <div className="mt-6">
        <SignInForm failure={failure}>
          {demoUserEnabled ? <DemoUserEntry /> : null}
        </SignInForm>
      </div>

      <section
        aria-labelledby="what-is-kept"
        className="mt-8 space-y-2 text-sm text-slate-700"
      >
        <h2 id="what-is-kept" className="font-semibold text-slate-900">
          What is kept
        </h2>
        <p>
          A Microsoft sign-in reads your name and your email address. They are
          kept in an encrypted cookie in your browser and, until the server
          restarts, in the memory of the server, together with the network
          address and the browser the session was started from. The memory of
          the server also holds the id of your Microsoft account.
        </p>
        {demoUserEnabled ? (
          <p>
            The demo user needs no account: no name and no email address are
            asked for. The network address and the browser of a demo session are
            kept in the same way.
          </p>
        ) : null}
        <p>Nothing is stored for good. A session ends after 24 hours.</p>
      </section>
    </main>
  );
}
