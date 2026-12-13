"use client";

import { type ReactNode, useEffect, useRef, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { MessagePage } from "@/components/ui/message-page";

function focusIfLost(target: HTMLElement | null): void {
  if (document.activeElement === document.body) {
    target?.focus({ preventScroll: true });
  }
}

export function ErrorPage({
  retry,
  children,
}: {
  retry: () => void;
  children?: ReactNode;
}) {
  const [trying, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);

  // This page takes the place of another with no page load, and so does the
  // page that comes back after "Try again". Both times the control that had
  // the focus is gone, so the focus goes to the main heading of what is
  // shown.
  useEffect(() => {
    focusIfLost(heading.current);
    return () => {
      focusIfLost(document.querySelector<HTMLElement>("h1"));
    };
  }, []);

  return (
    <MessagePage title="Something went wrong" headingRef={heading}>
      <p role="alert" className="mt-2 text-ink-secondary">
        This page could not be shown. Try again.
      </p>
      <Button
        className="mt-4"
        inactive={trying}
        onClick={() => {
          startTransition(retry);
        }}
      >
        {trying ? "Trying again..." : "Try again"}
      </Button>
      {children}
    </MessagePage>
  );
}
