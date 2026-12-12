"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import type { MockApi, MockSwitches } from "@/lib/mock-api/mock-api";

// `peek` gives the mock when it is open and never opens it, so it can be
// asked while React renders. `open` opens it, and can throw when the browser
// refuses the storage.
export type MockSource = {
  peek: () => MockApi | undefined;
  open: () => MockApi;
};

const OFF: MockSwitches = {
  slow: false,
  failsNextSave: false,
  failsNextAnswer: false,
};

const Source = createContext<MockSource | null>(null);

export function MockSwitchesProvider({
  source,
  children,
}: {
  source: MockSource;
  children: ReactNode;
}) {
  return <Source value={source}>{children}</Source>;
}

function nothingToUndo() {
  // No mock was listened to.
}

// `null` when no mock answers the page: the demo controls are not shown then.
export function useMockSwitches() {
  const source = useContext(Source);

  const subscribe = useCallback(
    (listener: () => void) => {
      try {
        return source?.open().onSwitch(listener) ?? nothingToUndo;
      } catch {
        // The page says that the demo cannot start.
        return nothingToUndo;
      }
    },
    [source],
  );
  const switches = useSyncExternalStore(
    subscribe,
    () => source?.peek()?.switches() ?? OFF,
    () => OFF,
  );

  if (source === null) return null;
  return {
    ...switches,
    setSlow: (slow: boolean) => {
      source.open().setSlow(slow);
    },
    failNextSave: (fails: boolean) => {
      source.open().failNextSave(fails);
    },
    failNextAnswer: (fails: boolean) => {
      source.open().failNextAnswer(fails);
    },
  };
}
