import { describe, expect, it } from "vitest";
import { partsOf } from "@/features/chat/answer-prompts";

const TEXT = "Ask me for a joke, or about the loan (or the ledger).";
const PHRASES = ["joke", "the loan", "the ledger"];

describe("the parts of an answer with phrases", () => {
  it("keep the mark that stands right after a phrase with that phrase", () => {
    expect(partsOf(TEXT, PHRASES)).toEqual([
      { text: "Ask me for a ", prompt: false, mark: "" },
      { text: "joke", prompt: true, mark: "," },
      { text: " or about ", prompt: false, mark: "" },
      { text: "the loan", prompt: true, mark: "" },
      { text: " (or ", prompt: false, mark: "" },
      { text: "the ledger", prompt: true, mark: ")." },
    ]);
  });

  it("put the text together again as it was", () => {
    const parts = partsOf(TEXT, PHRASES);

    expect(parts.map(({ text, mark }) => `${text}${mark}`).join("")).toBe(TEXT);
  });

  it("are one piece of text with no phrases", () => {
    expect(partsOf(TEXT, [])).toEqual([
      { text: TEXT, prompt: false, mark: "" },
    ]);
  });
});
