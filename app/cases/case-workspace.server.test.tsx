import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { CaseWorkspace } from "@/app/cases/case-workspace";

// Node.js has no `window`, so a workspace that asked for the width here
// would throw.
it("is sent by the server with both columns and the button of the panel, for the styles to choose from", () => {
  const html = renderToString(
    <CaseWorkspace
      reviewPoints={<p>The review points</p>}
      chat={<p>The chat</p>}
    />,
  );

  expect(html.split("The review points")).toHaveLength(2);
  expect(html.split("The chat")).toHaveLength(2);
  expect(html).toContain("Open chat");
  expect(html).not.toContain('role="dialog"');
});
