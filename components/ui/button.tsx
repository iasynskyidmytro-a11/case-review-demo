"use client";

import Link from "next/link";
import { type ComponentProps, useSyncExternalStore } from "react";

type Variant = "primary" | "secondary" | "ghost";

type ButtonProps = Omit<ComponentProps<"button">, "type" | "disabled"> & {
  variant?: Variant;
  inactive?: boolean;
};

const BASE =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2";

const ACTIVE: Record<Variant, string> = {
  primary:
    "bg-brand text-on-brand hover:bg-brand-hover focus-visible:outline-brand forced-colors:border",
  secondary:
    "border border-line-strong bg-surface text-ink hover:bg-surface-muted focus-visible:outline-brand",
  ghost:
    "border border-current/40 hover:bg-current/10 focus-visible:outline-current",
};

const INACTIVE: Record<Variant, string> = {
  primary: "bg-ink-muted text-on-brand forced-colors:border",
  secondary: "border border-line bg-surface-muted text-ink-secondary",
  ghost: "border border-current/25 opacity-70",
};

const INACTIVE_IN_FORCED_COLORS =
  "forced-colors:border-[GrayText] forced-colors:text-[GrayText]";

function subscribe() {
  return unsubscribe;
}

function unsubscribe() {
  // Nothing changes after the page has started, so there is nothing to undo.
}

export function Button({
  variant = "primary",
  inactive = false,
  onClick,
  className = "",
  ...rest
}: ButtonProps) {
  // False in the HTML from the server and until the page has started in the
  // browser: a press would do nothing, so the button says it is inactive.
  const started = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const off = inactive || !started;

  return (
    <button
      type="button"
      // Not `disabled`: a disabled button drops the keyboard focus, and the
      // focus would be lost in the middle of an action.
      aria-disabled={off}
      onClick={off ? undefined : onClick}
      className={`${BASE} ${off ? `cursor-not-allowed ${INACTIVE[variant]} ${INACTIVE_IN_FORCED_COLORS}` : `cursor-pointer ${ACTIVE[variant]}`} ${className}`}
      {...rest}
    />
  );
}

export function ButtonLink({
  className = "",
  ...rest
}: ComponentProps<typeof Link>) {
  return (
    <Link className={`${BASE} ${ACTIVE.primary} ${className}`} {...rest} />
  );
}
