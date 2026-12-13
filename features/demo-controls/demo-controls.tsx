"use client";

import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";
import {
  SidePanel,
  SidePanelContent,
  SidePanelTrigger,
} from "@/components/ui/side-panel";
import { startNewDataEpoch } from "@/lib/api/data-epoch";
import { useApiClient } from "@/lib/api/provider";
import { useMockSwitches } from "@/lib/mock-api/switches";

const HINT = "mt-1 text-sm text-ink-secondary";

const RESET_ENDED = {
  done: "The demo was reset.",
  failed: "The demo could not be reset.",
};

function Switch({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();

  return (
    <div>
      <label className="flex cursor-pointer items-center justify-between gap-4">
        <span className="font-semibold text-ink">{label}</span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="text-sm text-ink-secondary">
            {on ? "On" : "Off"}
          </span>
          <input
            type="checkbox"
            checked={on}
            aria-describedby={id}
            onChange={(event) => {
              onChange(event.target.checked);
            }}
            className="peer sr-only"
          />
          <span className="relative h-6 w-11 rounded-full bg-line-field after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-surface peer-checked:bg-brand peer-checked:after:translate-x-5 forced-colors:border forced-colors:border-[ButtonText] forced-colors:after:bg-[ButtonText] forced-colors:peer-checked:border-[Highlight] forced-colors:peer-checked:bg-[Highlight] forced-colors:peer-checked:after:bg-[HighlightText] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand" />
        </span>
      </label>
      <p id={id} className={HINT}>
        {hint}
      </p>
    </div>
  );
}

function Part({ children }: { children: ReactNode }) {
  return (
    <div className="border-line border-t py-4 first:border-t-0 first:pt-0">
      {children}
    </div>
  );
}

export function DemoControls() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const switches = useMockSwitches();
  const [open, setOpen] = useState(false);
  const [reset, setReset] = useState<"idle" | "running" | "done" | "failed">(
    "idle",
  );
  // A second press can come before the page has heard of the first.
  const resetting = useRef(false);
  const resetHint = useId();

  if (switches === null) return null;

  async function resetDemo() {
    if (resetting.current) return;
    resetting.current = true;
    setReset("running");
    // When the reset is sent, not when it is done: a save that starts while
    // the reset runs is of the new data, and a card that started again
    // after it would lose that save.
    startNewDataEpoch();
    try {
      // The client hands over any status, also one its types do not list.
      const status: number = (await api.resetDemo()).status;
      if (status !== 204) {
        throw new Error(
          `The API answered ${String(status)} to the reset of the demo.`,
        );
      }
      // An answer that was asked for before the reset is of the old data.
      await queryClient.cancelQueries();
      // A list that could not be asked for again would still show the old
      // data: that is a reset that did not work.
      await queryClient.invalidateQueries(undefined, { throwOnError: true });
      setReset("done");
    } catch {
      setReset("failed");
    } finally {
      resetting.current = false;
    }
  }

  return (
    <>
      {/* The panel is not in the page while it is closed. */}
      <p role="status" className="sr-only">
        {open || reset === "idle" || reset === "running"
          ? ""
          : RESET_ENDED[reset]}
      </p>
      <SidePanel
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setReset((now) => (now === "running" ? now : "idle"));
        }}
      >
        <SidePanelTrigger variant="ghost">Demo controls</SidePanelTrigger>
        <SidePanelContent title="Demo controls">
          <p className={`${HINT} mt-0 mb-4`}>
            These controls exist only in the demo. They change how the mock of
            the API answers in this tab.
          </p>
          <Part>
            <p className="font-semibold text-ink">Reset demo</p>
            <p id={resetHint} className={HINT}>
              Puts the starting data back. Every decision and every chat message
              of this demo is lost.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                inactive={reset === "running"}
                aria-describedby={resetHint}
                onClick={() => {
                  void resetDemo();
                }}
              >
                Reset demo
              </Button>
              <p role="status" className="text-sm text-ink-secondary">
                {reset === "running" ? "Resetting..." : ""}
                {reset === "done" ? RESET_ENDED.done : ""}
              </p>
            </div>
            {reset === "failed" ? (
              <ErrorMessage className="mt-3">
                {RESET_ENDED.failed} Try again.
              </ErrorMessage>
            ) : null}
          </Part>
          <Part>
            <Switch
              label="Slow requests"
              hint="Every answer takes two seconds, so that loading and saving can be seen."
              on={switches.slow}
              onChange={switches.setSlow}
            />
          </Part>
          <Part>
            <Switch
              label="Fail next save"
              hint="The next Accept, Reject or Undo fails once. The switch turns itself off when that has happened."
              on={switches.failsNextSave}
              onChange={switches.failNextSave}
            />
          </Part>
          <Part>
            <Switch
              label="Fail next answer"
              hint="The next chat answer fails once, after its first words. The switch turns itself off when that has happened."
              on={switches.failsNextAnswer}
              onChange={switches.failNextAnswer}
            />
          </Part>
        </SidePanelContent>
      </SidePanel>
    </>
  );
}
