import { describe, expect, it } from "vitest";
import { failureFromCallback } from "@/lib/auth/failure";

describe("the reason a sign-in came back with", () => {
  it("is none when the address names no error", () => {
    expect(failureFromCallback(undefined)).toBeNull();
  });

  it("is a cancelled sign-in when Microsoft says access was denied", () => {
    expect(failureFromCallback("access_denied")).toBe("cancelled");
  });

  it("is a plain failure for anything else, whatever the address holds", () => {
    expect(failureFromCallback("unable_to_get_user_info")).toBe("failed");
    expect(failureFromCallback("<script>")).toBe("failed");
    expect(failureFromCallback(["access_denied", "x"])).toBe("failed");
  });
});
