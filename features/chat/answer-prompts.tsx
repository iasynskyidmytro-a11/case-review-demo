"use client";

import { createContext, type ReactNode, useContext } from "react";

type NamesIn = (answer: string) => readonly string[];

type Hints = {
  promptsOf: NamesIn;
  speakersOf: NamesIn;
  greeting: string | undefined;
};

const NONE: readonly string[] = [];
const none: NamesIn = () => NONE;

const Given = createContext<Hints>({
  promptsOf: none,
  speakersOf: none,
  greeting: undefined,
});

// Whoever answers the chat can name phrases of a whole answer that the user
// picks as the next message, the speakers of an answer that is a dialogue,
// and a first message for the chat to open with. With nobody to say so, an
// answer is plain text and the chat opens empty.
export function AnswerPrompts({
  of,
  speakersOf = none,
  greeting,
  children,
}: {
  of: NamesIn;
  speakersOf?: NamesIn;
  greeting?: string;
  children: ReactNode;
}) {
  return (
    <Given value={{ promptsOf: of, speakersOf, greeting }}>{children}</Given>
  );
}

export function useAnswerPrompts(): NamesIn {
  return useContext(Given).promptsOf;
}

export function useAnswerSpeakers(): NamesIn {
  return useContext(Given).speakersOf;
}

export function useGreeting(): string | undefined {
  return useContext(Given).greeting;
}

// `mark`: what stands right after a phrase with no space between, such as a
// comma. It is kept with the phrase, so that it never starts a line.
export type TextPart = { text: string; prompt: boolean; mark: string };

const MARK_AFTER = /^[,.;:!?)\]}"'…]+/;

export function partsOf(text: string, prompts: readonly string[]): TextPart[] {
  if (prompts.length === 0) return [{ text, prompt: false, mark: "" }];
  const phrases = prompts.map((prompt) =>
    prompt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const parts: TextPart[] = [];
  for (const piece of text.split(new RegExp(`(${phrases.join("|")})`))) {
    if (piece === "") continue;
    if (prompts.includes(piece)) {
      parts.push({ text: piece, prompt: true, mark: "" });
      continue;
    }
    const phrase = parts.length === 0 ? undefined : parts[parts.length - 1];
    const mark = phrase?.prompt ? (MARK_AFTER.exec(piece)?.[0] ?? "") : "";
    if (phrase !== undefined) phrase.mark = mark;
    const rest = piece.slice(mark.length);
    if (rest !== "") parts.push({ text: rest, prompt: false, mark: "" });
  }
  return parts;
}

export type DialogueLine = { speaker?: string; text: string };

export function linesOf(
  text: string,
  speakers: readonly string[],
): DialogueLine[] {
  return text.split("\n").map((line) => {
    const speaker = speakers.find((name) => line.startsWith(`${name}: `));
    return speaker === undefined
      ? { text: line }
      : { speaker, text: line.slice(speaker.length + 2) };
  });
}
