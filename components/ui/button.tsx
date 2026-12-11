"use client";

import { type ComponentProps, useSyncExternalStore } from "react";

type Variant = "primary" | "secondary";

type ButtonProps = Omit<ComponentProps<"button">, "type" | "disabled"> & {
  variant?: Variant;
  inactive?: boolean;
};

const BASE =
  "inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700";

const ACTIVE: Record<Variant, string> = {
  primary: "bg-slate-900 text-white hover:bg-slate-700",
  secondary:
    "border border-slate-500 bg-white text-slate-900 hover:bg-slate-100",
};

const INACTIVE: Record<Variant, string> = {
  primary: "cursor-not-allowed bg-slate-500 text-white",
  secondary:
    "cursor-not-allowed border border-slate-300 bg-slate-100 text-slate-600",
};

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
      className={`${BASE} ${off ? INACTIVE[variant] : ACTIVE[variant]} ${className}`}
      {...rest}
    />
  );
}
