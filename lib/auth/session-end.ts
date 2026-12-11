import { SIGN_IN_PATH } from "@/lib/routes";

// A timer takes a longer delay for one of 1 ms.
const LONGEST_TIMER_MS = 2 ** 31 - 1;

const cleanups = new Set<() => void>();
let endsAt: number | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let ended = false;

// A cleanup that throws does not keep the others from running.
function runAll(pending: readonly (() => void)[]): void {
  if (pending.length === 0) return;
  try {
    pending[0]();
  } finally {
    runAll(pending.slice(1));
  }
}

export function onSessionEnd(cleanup: () => void): () => void {
  if (ended) cleanup();
  else cleanups.add(cleanup);
  return () => {
    cleanups.delete(cleanup);
  };
}

export function endSession(): void {
  if (ended) return;
  ended = true;
  clearTimeout(timer);
  const pending = [...cleanups];
  cleanups.clear();
  try {
    runAll(pending);
  } finally {
    window.location.assign(SIGN_IN_PATH);
  }
}

// A session whose time is up is ended here, whoever asks first.
export function sessionHasEnded(): boolean {
  if (!ended && endsAt !== undefined && Date.now() >= endsAt) endSession();
  return ended;
}

// `msLeft` was counted on the server before the page arrived, so the end is
// never early. A number used again later must not move it.
export function watchSessionEnd(msLeft: number): () => void {
  const end = Math.min(endsAt ?? Number.POSITIVE_INFINITY, Date.now() + msLeft);
  endsAt = end;

  const arm = () => {
    if (sessionHasEnded()) return;
    timer = setTimeout(arm, Math.min(end - Date.now(), LONGEST_TIMER_MS));
  };
  // A timer is late in a background tab and stops while the computer sleeps.
  const check = () => {
    sessionHasEnded();
  };
  // A page from the cache of the browser was not checked by the server.
  const reload = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    const hadEnded = ended;
    if (hadEnded || !sessionHasEnded()) window.location.reload();
  };

  clearTimeout(timer);
  arm();
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  window.addEventListener("pageshow", reload);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("focus", check);
    window.removeEventListener("pageshow", reload);
  };
}
