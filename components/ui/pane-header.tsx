"use client";

import { createContext, type ReactNode, useContext } from "react";
import { createPortal } from "react-dom";

// `undefined`: there is no pane around, as in a test of one part of the
// page. `null`: the pane has not put its heading row into the page yet.
const Place = createContext<HTMLElement | null | undefined>(undefined);

export function PaneHeaderPlace({
  place,
  children,
}: {
  place: HTMLElement | null;
  children: ReactNode;
}) {
  return <Place value={place}>{children}</Place>;
}

export function InPaneHeader({ children }: { children: ReactNode }) {
  const place = useContext(Place);
  if (place === undefined) return children;
  return place === null ? null : createPortal(children, place);
}
