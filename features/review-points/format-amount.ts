const AUSTRALIAN_DOLLARS = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
});

export function formatAmount(amountCents: number): string {
  return AUSTRALIAN_DOLLARS.format(amountCents / 100);
}
