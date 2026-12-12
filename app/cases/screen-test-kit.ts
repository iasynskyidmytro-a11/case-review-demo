import { act } from "@testing-library/react";
import { vi } from "vitest";

// jsdom has no `matchMedia`. This one answers the one question the
// workspace asks, and tells it when the answer changes.
export function screenThatIs(width: "wide" | "narrow") {
  let wide = width === "wide";
  const asked = new Set<string>();
  const listeners = new Set<() => void>();
  vi.stubGlobal("matchMedia", (query: string) => {
    asked.add(query);
    return {
      get matches() {
        return wide;
      },
      addEventListener: (_event: string, listener: () => void) => {
        listeners.add(listener);
      },
      removeEventListener: (_event: string, listener: () => void) => {
        listeners.delete(listener);
      },
    };
  });
  return {
    asked,
    become(next: "wide" | "narrow") {
      wide = next === "wide";
      act(() => {
        for (const listener of listeners) listener();
      });
    },
  };
}
