import { useSyncExternalStore } from "react";

// Changes when the data behind the API was replaced as a whole. A part of
// the page that keeps state of its own about that data takes it as a key
// and so starts again, without knowing what replaced the data.
let epoch = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function startNewDataEpoch(): void {
  epoch += 1;
  for (const listener of [...listeners]) listener();
}

export function useDataEpoch(): number {
  return useSyncExternalStore(
    subscribe,
    () => epoch,
    () => 0,
  );
}
