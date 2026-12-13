import type { ReactNode, Ref } from "react";
import { Brand } from "@/components/ui/brand";

export function MessagePage({
  title,
  headingRef,
  children,
}: {
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-10">
      <p className="text-sm font-semibold">
        <Brand />
      </p>
      <div className="mt-5 rounded-xl border border-line bg-surface p-6 shadow-xs">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="break-words rounded-sm text-2xl font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}
