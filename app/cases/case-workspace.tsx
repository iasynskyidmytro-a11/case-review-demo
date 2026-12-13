"use client";

import { type ReactNode, useState, useSyncExternalStore } from "react";
import {
  PANE,
  PANE_BODY_FILLED,
  PANE_HEADER,
  PANE_TITLE,
} from "@/components/ui/pane";
import { PaneHeaderPlace } from "@/components/ui/pane-header";
import {
  SidePanel,
  SidePanelContent,
  SidePanelTrigger,
} from "@/components/ui/side-panel";

// The `lg` of Tailwind: the width from which the classes below make two
// columns.
const TWO_COLUMNS = "(min-width: 64rem)";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(TWO_COLUMNS);
  query.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
  };
}

function Pane({
  title,
  action,
  white = false,
  className,
  children,
}: {
  title: string;
  action?: ReactNode;
  white?: boolean;
  className: string;
  children: ReactNode;
}) {
  const [headerPlace, setHeaderPlace] = useState<HTMLElement | null>(null);

  return (
    <section
      // Not `aria-labelledby` with the id of the heading: in the Firefox that
      // Playwright brings, reading the property `ariaLabelledByElements` of
      // this section crashes the page, and axe reads it.
      aria-label={title}
      className={`${white ? PANE : "min-h-0 min-w-0 flex-col"} ${className}`}
    >
      <div
        className={
          white
            ? PANE_HEADER
            : "flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
        }
      >
        <h2 className={`${PANE_TITLE} mr-auto`}>{title}</h2>
        {action}
        <div ref={setHeaderPlace} className="contents" />
      </div>
      {/* Without `relative`, screen-reader-only text makes the page scroll. */}
      <div
        className={`${white ? PANE_BODY_FILLED : "flex min-h-0 flex-1 flex-col pt-4 lg:pr-3 lg:[scrollbar-gutter:stable]"} relative lg:overflow-y-auto`}
      >
        <PaneHeaderPlace place={headerPlace}>{children}</PaneHeaderPlace>
      </div>
    </section>
  );
}

// The chat is shown in one of two places: a column on a wide screen, a panel
// over the review points on a narrow one. It is in the page once at a time,
// so it starts again when it moves from one place to the other.
export function CaseWorkspace({
  reviewPoints,
  chat,
}: {
  reviewPoints: ReactNode;
  chat: ReactNode;
}) {
  // The server does not know the width. It sends the column, which the
  // classes hide on a narrow screen until the page has started there.
  const hasTwoColumns = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(TWO_COLUMNS).matches,
    () => true,
  );
  const [panelOpen, setPanelOpen] = useState(false);
  // Otherwise a panel left open comes back when the screen is narrow again.
  if (hasTwoColumns && panelOpen) setPanelOpen(false);

  return (
    <SidePanel open={panelOpen} onOpenChange={setPanelOpen}>
      <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:min-h-48 lg:flex-row lg:px-6 lg:pb-6">
        <Pane
          title="Review points"
          className="flex flex-1 lg:flex-[65_1_0%]"
          action={
            <SidePanelTrigger className="lg:hidden">Open chat</SidePanelTrigger>
          }
        >
          {reviewPoints}
        </Pane>
        {hasTwoColumns ? (
          <Pane
            title="Chat"
            white
            className="hidden rounded-xl border lg:flex lg:flex-[35_1_0%]"
          >
            {chat}
          </Pane>
        ) : null}
      </main>
      {hasTwoColumns ? null : (
        <SidePanelContent title="Chat" filled>
          {chat}
        </SidePanelContent>
      )}
    </SidePanel>
  );
}
