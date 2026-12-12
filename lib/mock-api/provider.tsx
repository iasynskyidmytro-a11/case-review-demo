"use client";

import {
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Brand } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { type ApiClient, createApiClient } from "@/lib/api/client";
import { ApiClientProvider } from "@/lib/api/provider";
import { onSessionEnd, sessionHasEnded } from "@/lib/auth/session-end";
import { openDemoStorage } from "@/lib/demo-data/storage";
import {
  createMockApi,
  MOCK_BASE_PATH,
  type MockApi,
} from "@/lib/mock-api/mock-api";
import { MockSwitchesProvider } from "@/lib/mock-api/switches";

// One mock for the page, kept outside React: a second one would not be
// cancelled by a reset or closed at the end of the session. A page belongs
// to one session, because a sign-in and a sign-out load the next page in
// full, so the mark of a later render is not read.
let mock: MockApi | undefined;
let browserClient: ApiClient | undefined;
let storageRefused = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setStorageRefused(refused: boolean): void {
  if (storageRefused === refused) return;
  storageRefused = refused;
  for (const listener of listeners) listener();
}

// Never called while React renders: it writes to the session storage and
// registers the end of the session. An effect calls it, and so does the
// first request, because the effects of the page run before the effect of
// this provider.
function openMock(sessionMark: string): MockApi {
  if (mock !== undefined) return mock;
  try {
    const storage = openDemoStorage(window.sessionStorage, sessionMark);
    // The storage opens also when the browser refused to take the data. A
    // write of what was just read fails then, and changes nothing if not.
    storage.write(storage.read());
    const opened = createMockApi({ storage, sessionHasEnded });
    onSessionEnd(opened.close);
    mock = opened;
  } catch (error) {
    setStorageRefused(true);
    throw error;
  }
  setStorageRefused(false);
  return mock;
}

function tryToOpen(sessionMark: string): boolean {
  try {
    openMock(sessionMark);
    return true;
  } catch {
    // The page shows it: `storageRefused` is set.
    return false;
  }
}

function clientOf(sessionMark: string): ApiClient {
  // A path as the base address cannot be asked for on a server, so this
  // client sends nothing there.
  if (typeof window === "undefined") {
    return createApiClient({ baseUrl: MOCK_BASE_PATH });
  }
  browserClient ??= createApiClient({
    // With the address of the page in it: jsdom has no `Request` of its own,
    // and the one of Node.js cannot take a path alone.
    baseUrl: `${window.location.origin}${MOCK_BASE_PATH}`,
    transport: (request) => openMock(sessionMark).transport(request),
  });
  return browserClient;
}

export function MockApiProvider({
  sessionMark,
  signedInUser,
  children,
}: {
  sessionMark: string;
  // Shown when the demo cannot start, so that the user can still sign out.
  signedInUser: ReactNode;
  children: ReactNode;
}) {
  const refused = useSyncExternalStore(
    subscribe,
    () => storageRefused,
    () => false,
  );

  const page = useRef<HTMLDivElement>(null);
  const [startedLate, setStartedLate] = useState(false);
  const source = useMemo(
    () => ({ peek: () => mock, open: () => openMock(sessionMark) }),
    [sessionMark],
  );

  useEffect(() => {
    tryToOpen(sessionMark);
  }, [sessionMark]);

  useEffect(() => {
    if (startedLate) {
      page.current
        ?.querySelector<HTMLElement>("h1")
        ?.focus({ preventScroll: true });
    }
  }, [startedLate]);

  // The same element before and after the start: assistive technology says
  // a text that changes in a place it already listens to.
  const notice = (
    <p role="status" className="sr-only">
      {startedLate && !refused ? "The demo has started." : ""}
    </p>
  );

  if (refused) {
    return (
      <>
        {notice}
        <main className="mx-auto max-w-xl px-4 py-10">
          <p className="text-sm font-semibold">
            <Brand />
          </p>
          <div className="mt-5 rounded-xl border border-line bg-surface p-6 shadow-xs">
            <h1 className="text-2xl font-semibold tracking-tight">
              The demo cannot start
            </h1>
            <p role="alert" className="mt-2 text-ink-secondary">
              The demo keeps its data in the session storage of this browser,
              and the browser does not let this page use it. Allow this site to
              store data, then try again. If this message stays, reload the
              page.
            </p>
            <Button
              className="mt-4"
              onClick={() => {
                if (tryToOpen(sessionMark)) setStartedLate(true);
              }}
            >
              Try again
            </Button>
            <div className="mt-6 border-t border-line pt-4">{signedInUser}</div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      {notice}
      <div ref={page} className="contents">
        <ApiClientProvider client={clientOf(sessionMark)}>
          <MockSwitchesProvider source={source}>
            {children}
          </MockSwitchesProvider>
        </ApiClientProvider>
      </div>
    </>
  );
}
