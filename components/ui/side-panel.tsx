"use client";

import {
  Close,
  Content,
  Overlay,
  Portal,
  Root,
  Title,
  Trigger,
} from "@radix-ui/react-dialog";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  PANE,
  PANE_BODY,
  PANE_BODY_FILLED,
  PANE_HEADER,
  PANE_TITLE,
} from "@/components/ui/pane";

export function SidePanel({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Root open={open} onOpenChange={onOpenChange}>
      {children}
    </Root>
  );
}

// The library puts the focus back on this button when the panel closes, and
// on no other control: a panel opened in another way leaves the focus lost.
export function SidePanelTrigger(props: ComponentProps<typeof Button>) {
  return (
    <Trigger asChild>
      <Button variant="secondary" {...props} />
    </Trigger>
  );
}

export function SidePanelContent({
  title,
  filled = false,
  children,
}: {
  title: string;
  filled?: boolean;
  children: ReactNode;
}) {
  return (
    <Portal>
      <Overlay className="fixed inset-0 bg-ink/40" />
      <Content
        className={`${PANE} fixed inset-y-0 right-0 flex w-full max-w-md min-[28rem]:border-l sm:rounded-l-xl`}
      >
        <div className={PANE_HEADER}>
          <Title className={PANE_TITLE}>{title}</Title>
          <Close asChild>
            <Button variant="secondary">Close</Button>
          </Close>
        </div>
        <div
          className={`${filled ? PANE_BODY_FILLED : PANE_BODY} overflow-y-auto`}
        >
          {children}
        </div>
      </Content>
    </Portal>
  );
}
