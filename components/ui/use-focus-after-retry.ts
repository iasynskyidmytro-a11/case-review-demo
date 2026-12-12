import { useCallback, useEffect, useRef, useState } from "react";

// "Try again" goes away when its answer comes, and the focus would be lost
// with it. Only an answer to that button moves the focus: a request the page
// repeats by itself does not. The focus is not taken from another control,
// and the page is not scrolled to the target.
export function useFocusAfterRetry(refetch: () => Promise<{ data: unknown }>) {
  const element = useRef<HTMLElement | null>(null);
  const [answersToTryAgain, setAnswersToTryAgain] = useState(0);

  useEffect(() => {
    if (answersToTryAgain > 0 && document.activeElement === document.body) {
      element.current?.focus({ preventScroll: true });
    }
  }, [answersToTryAgain]);

  const target = useCallback((next: HTMLElement | null) => {
    element.current = next;
  }, []);

  function tryAgain() {
    void refetch().then((result) => {
      if (result.data !== undefined) setAnswersToTryAgain((count) => count + 1);
    });
  }

  return { target, tryAgain };
}
