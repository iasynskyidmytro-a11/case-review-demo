import { expect, it } from "vitest";
import { formatAmount } from "@/features/review-points/format-amount";

it.each([
  [1845000, "$18,450.00"],
  [125501, "$1,255.01"],
  [100000000, "$1,000,000.00"],
  [5, "$0.05"],
  [0, "$0.00"],
  [-125500, "-$1,255.00"],
])("shows %i cents as %s", (amountCents, shown) => {
  expect(formatAmount(amountCents)).toBe(shown);
});
