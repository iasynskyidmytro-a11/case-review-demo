// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  type DemoState,
  emptyState,
  openDemoStorage,
} from "@/lib/demo-data/storage";

const work: DemoState = {
  decisions: {
    "rp-1": { outcome: "accepted", decidedAt: "2025-08-14T03:20:00.000Z" },
    "rp-2": {
      outcome: "rejected",
      note: "Receipt requested.",
      decidedAt: "2025-08-14T03:21:00.000Z",
    },
  },
  messages: [
    {
      id: "3f0c1c5e-8a55-4d0b-9b1e-0d6c1a2f4e10",
      role: "user",
      text: "Why is the motor vehicle figure flagged?",
      createdAt: "2025-08-14T03:21:05.000Z",
    },
    {
      id: "9a7b2d14-55c3-4f6e-8d21-7b3e5c9f0a42",
      role: "assistant",
      text: "It is 48% higher than last year.",
      createdAt: "2025-08-14T03:21:09.000Z",
      inReplyTo: "3f0c1c5e-8a55-4d0b-9b1e-0d6c1a2f4e10",
    },
  ],
};

function open(session = "session-one") {
  return openDemoStorage(window.sessionStorage, session);
}

function without(stored: Record<string, unknown>, member: string) {
  return Object.fromEntries(
    Object.entries(stored).filter(([name]) => name !== member),
  );
}

function tamper(change: (stored: Record<string, unknown>) => unknown): void {
  const key = sessionStorage.key(0) ?? "";
  const stored = JSON.parse(sessionStorage.getItem(key) ?? "{}") as Record<
    string,
    unknown
  >;
  sessionStorage.setItem(key, JSON.stringify(change(stored)));
}

describe("the demo data in the session storage", () => {
  it("starts empty, and takes its key when it is opened", () => {
    expect(open().read()).toEqual(emptyState());
    expect(sessionStorage).toHaveLength(1);
  });

  it("is still there after a reload, under one key", () => {
    open().write(work);

    expect(open().read()).toEqual(work);
    expect(sessionStorage).toHaveLength(1);
  });

  it("of an earlier session is gone as soon as a new session opens the storage", () => {
    open("session-one").write(work);

    const next = open("session-two");

    expect(next.read()).toEqual(emptyState());
    expect(sessionStorage).toHaveLength(1);
    expect(sessionStorage.getItem(sessionStorage.key(0) ?? "")).not.toContain(
      "Receipt requested.",
    );
  });

  it.each([
    ["an older version", (stored) => ({ ...stored, version: 0 })],
    ["no version", (stored) => without(stored, "version")],
    [
      "a list in place of the decisions",
      (stored) => ({ ...stored, decisions: [] }),
    ],
    [
      "a decision with an outcome the contract does not have",
      (stored) => ({
        ...stored,
        decisions: { "rp-1": { outcome: "postponed", decidedAt: "x" } },
      }),
    ],
    [
      "a decision with no time",
      (stored) => ({
        ...stored,
        decisions: { "rp-1": { outcome: "accepted" } },
      }),
    ],
    ["no messages", (stored) => without(stored, "messages")],
    [
      "a message with no text",
      (stored) => ({
        ...stored,
        messages: [{ id: "1", role: "user", createdAt: "x" }],
      }),
    ],
    [
      "a decision whose time is not a time",
      (stored) => ({
        ...stored,
        decisions: { "rp-1": { outcome: "accepted", decidedAt: "yesterday" } },
      }),
    ],
    [
      "a decision on a day that does not exist",
      (stored) => ({
        ...stored,
        decisions: {
          "rp-1": {
            outcome: "accepted",
            decidedAt: "2025-02-30T03:20:00.000Z",
          },
        },
      }),
    ],
    [
      "a message whose time is not a time",
      (stored) => ({
        ...stored,
        messages: [{ ...work.messages[0], createdAt: "14 August 2025" }],
      }),
    ],
    [
      "a message whose id is no UUID",
      (stored) => ({
        ...stored,
        messages: [{ ...work.messages[0], id: "message-1" }],
      }),
    ],
    [
      "a message whose id is in capital letters, which the mock never stores",
      (stored) => ({
        ...stored,
        messages: [
          { ...work.messages[0], id: work.messages[0]?.id.toUpperCase() },
        ],
      }),
    ],
    [
      "an answer to something that is no UUID",
      (stored) => ({
        ...stored,
        messages: [
          work.messages[0],
          { ...work.messages[1], inReplyTo: "the question" },
        ],
      }),
    ],
    ["a text in place of the object", () => "demo"],
    ["null", () => null],
  ] satisfies [string, (stored: Record<string, unknown>) => unknown][])(
    "that holds %s gives the starting set",
    (_what, change) => {
      open().write(work);
      tamper(change);

      expect(open().read()).toEqual(emptyState());
    },
  );

  it("that is damaged is replaced by the starting set when the page is loaded again, and by the next change before that", () => {
    const storage = open();
    storage.write(work);
    const damage = (stored: Record<string, unknown>) => ({
      ...stored,
      messages: [{ ...work.messages[0], createdAt: "damaged" }],
    });

    tamper(damage);
    storage.write({ ...emptyState(), messages: work.messages });
    const afterAChange = storage.read();
    tamper(damage);
    const reloaded = open();

    expect(afterAChange.messages).toEqual(work.messages);
    expect(reloaded.read()).toEqual(emptyState());
    expect(sessionStorage.getItem(sessionStorage.key(0) ?? "")).not.toContain(
      "damaged",
    );
  });

  it("that is not JSON gives the starting set", () => {
    open().write(work);
    sessionStorage.setItem(sessionStorage.key(0) ?? "", "{ not json");

    expect(open().read()).toEqual(emptyState());
  });

  it("gives the starting set when the browser refuses to read the storage", () => {
    open().write(work);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("The storage is blocked.", "SecurityError");
    });

    expect(open().read()).toEqual(emptyState());
  });

  it("keeps what was stored when the browser refuses a write", () => {
    const storage = open();
    storage.write(work);
    const refusal = new DOMException(
      "The storage is full.",
      "QuotaExceededError",
    );
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw refusal;
    });

    expect(() => {
      storage.write(emptyState());
    }).toThrow(refusal);
    expect(storage.read()).toEqual(work);
  });
});

describe("a storage whose key a newer session has taken", () => {
  const kept = () => sessionStorage.getItem(sessionStorage.key(0) ?? "");

  function taken() {
    const old = open("session-one");
    old.write(work);
    const next = open("session-two");
    next.write({ ...emptyState(), messages: work.messages.slice(0, 1) });
    return { old, next };
  }

  it("refuses to write, and the data of the new session stays as it is", () => {
    const { old } = taken();
    const before = kept();

    expect(() => {
      old.write(work);
    }).toThrow("no longer belongs to this session");
    expect(kept()).toBe(before);
    expect(old.read()).toEqual(emptyState());
  });

  it("removes nothing", () => {
    const { old } = taken();
    const before = kept();

    old.clear();

    expect(kept()).toBe(before);
  });

  it("does not take the key back, also after the new session has removed its data", () => {
    const { old, next } = taken();

    next.clear();

    expect(() => {
      old.write(work);
    }).toThrow("no longer belongs to this session");
    expect(sessionStorage).toHaveLength(0);
    expect(old.read()).toEqual(emptyState());
  });

  it("is not taken either when the browser refuses the first write", () => {
    const refused = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("The storage is full.", "QuotaExceededError");
      });
    const storage = open();
    refused.mockRestore();

    expect(storage.read()).toEqual(emptyState());
    expect(() => {
      storage.write(work);
    }).toThrow("no longer belongs to this session");
    expect(sessionStorage).toHaveLength(0);
  });
});

describe("clearing the demo data", () => {
  it("removes the data of the session", () => {
    const storage = open();
    storage.write(work);

    storage.clear();

    expect(sessionStorage).toHaveLength(0);
    expect(storage.read()).toEqual(emptyState());
  });

  it("leaves the data of a session that started later", () => {
    const old = open("session-one");
    old.write(work);
    const next = open("session-two");
    next.write({ ...emptyState(), messages: work.messages.slice(0, 1) });

    old.clear();

    expect(next.read().messages).toHaveLength(1);
  });

  it("removes the data of the session also when its content is damaged", () => {
    const storage = open();
    storage.write(work);
    tamper((stored) => ({ ...stored, decisions: "damaged", messages: [1] }));

    storage.clear();

    expect(sessionStorage).toHaveLength(0);
  });

  it.each([
    ["of a version it does not know", { version: 2 }],
    [
      "of another session, damaged or not",
      { session: "session-two", messages: [1] },
    ],
  ])("leaves data %s", (_what, change) => {
    const storage = open();
    storage.write(work);
    tamper((stored) => ({ ...stored, ...change }));
    const kept = sessionStorage.getItem(sessionStorage.key(0) ?? "");

    storage.clear();

    expect(sessionStorage.getItem(sessionStorage.key(0) ?? "")).toBe(kept);
  });
});
