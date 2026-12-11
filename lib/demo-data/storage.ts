import type { ChatMessage, Decision } from "@/lib/api/client";

export type DemoState = {
  decisions: Partial<Record<string, Decision>>;
  messages: ChatMessage[];
};

export type DemoStorage = {
  read: () => DemoState;
  write: (state: DemoState) => void;
  clear: () => void;
};

const KEY = "case-review-demo";
const VERSION = 1;

// In small letters only: the mock stores a UUID in one form.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalText(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

function isUuid(value: unknown): boolean {
  return typeof value === "string" && UUID.test(value);
}

// A time as `toISOString` writes it, which is the form the mock stores.
function isTime(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString() === value;
}

function isDecision(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.outcome === "accepted" || value.outcome === "rejected") &&
    isTime(value.decidedAt) &&
    isOptionalText(value.note)
  );
}

function isChatMessage(value: unknown): boolean {
  return (
    isRecord(value) &&
    isUuid(value.id) &&
    (value.role === "user" || value.role === "assistant") &&
    typeof value.text === "string" &&
    isTime(value.createdAt) &&
    (value.inReplyTo === undefined || isUuid(value.inReplyTo))
  );
}

function isState(value: Record<string, unknown>): value is DemoState {
  return (
    isRecord(value.decisions) &&
    Object.values(value.decisions).every(isDecision) &&
    Array.isArray(value.messages) &&
    value.messages.every(isChatMessage)
  );
}

export function emptyState(): DemoState {
  return { decisions: {}, messages: [] };
}

export function openDemoStorage(
  storage: Storage,
  session: string,
): DemoStorage {
  // Of this session and version, whatever the state of its content.
  function held(): Record<string, unknown> | null {
    try {
      const value: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
      const isOurs =
        isRecord(value) &&
        value.version === VERSION &&
        value.session === session;
      return isOurs ? value : null;
    } catch {
      return null;
    }
  }

  function sound(): DemoState | null {
    const value = held();
    return value !== null && isState(value)
      ? { decisions: value.decisions, messages: value.messages }
      : null;
  }

  function put(state: DemoState): void {
    storage.setItem(
      KEY,
      JSON.stringify({ version: VERSION, session, ...state }),
    );
  }

  // Taken here and nowhere else. A page opens with the newest session, so
  // what it finds now is older; what it finds later can be newer.
  if (sound() === null) {
    try {
      put(emptyState());
    } catch {
      // Not taken: reads give the starting set and writes are refused.
    }
  }

  return {
    read: () => sound() ?? emptyState(),
    write(state) {
      if (held() === null) {
        throw new DOMException(
          "The demo data no longer belongs to this session.",
          "InvalidStateError",
        );
      }
      put(state);
    },
    clear() {
      if (held() !== null) storage.removeItem(KEY);
    },
  };
}
