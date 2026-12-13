import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { MessagePage } from "@/components/ui/message-page";
import { DEMO_CASE_PATH } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Page not found - Case Review Demo",
};

export default function NotFound() {
  return (
    <MessagePage title="Page not found">
      <p className="mt-2 text-ink-secondary">
        There is no page at this address.
      </p>
      <ButtonLink href={DEMO_CASE_PATH} className="mt-4">
        Go to the demo case
      </ButtonLink>
    </MessagePage>
  );
}
