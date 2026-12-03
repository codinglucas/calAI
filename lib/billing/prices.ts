// Pro's prices. Pure data, safe to import from client components. The Stripe
// prices are created by scripts/stripe-setup.mjs and found by lookup key, so
// no price IDs live in config.

export type BillingInterval = "month" | "year";

export const PRICE_LOOKUP_KEYS: Record<BillingInterval, string> = {
  month: "pro_monthly",
  year: "pro_yearly",
};

/** What the pricing page shows. Keep in sync with scripts/stripe-setup.mjs. */
export const PRO_PRICES: Record<
  BillingInterval,
  { perMonth: string; billed: string; label: string }
> = {
  month: { perMonth: "$4.99", billed: "$4.99 billed monthly", label: "Monthly" },
  year: { perMonth: "$2.99", billed: "$35.88 billed yearly", label: "Yearly" },
};

export function parseInterval(value: unknown): BillingInterval {
  return value === "year" ? "year" : "month";
}
