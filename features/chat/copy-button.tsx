import { useEffect, useState } from "react";

const COPIED_MS = 2000;

const BUTTON =
  "inline-flex size-7 flex-none cursor-pointer items-center justify-center rounded-md hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export function CopyButton({
  text,
  onResult,
}: {
  text: string;
  onResult: (copied: boolean) => void;
}) {
  const [copy, setCopy] = useState<number | null>(null);

  useEffect(() => {
    if (copy === null) return;
    const timer = setTimeout(() => {
      setCopy(null);
    }, COPIED_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [copy]);

  async function copyText() {
    let copied = true;
    try {
      // Also thrown here: a page that is not served securely has no
      // `navigator.clipboard`.
      await navigator.clipboard.writeText(text);
    } catch {
      copied = false;
    }
    setCopy((last) => (copied ? (last ?? 0) + 1 : null));
    onResult(copied);
  }

  const copied = copy !== null;
  const name = copied ? "Copied" : "Copy response";

  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      onClick={() => {
        void copyText();
      }}
      className={`${BUTTON} ${copied ? "text-success" : "text-ink-secondary hover:text-ink"}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-4 fill-none stroke-[1.5] stroke-current"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {copied ? (
          <path d="M3 8.5l3.25 3.25L13 4.75" />
        ) : (
          <>
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
            <path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
          </>
        )}
      </svg>
    </button>
  );
}
