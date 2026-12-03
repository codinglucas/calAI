import { describe, expect, it } from "vitest";
import { parseInterval } from "@/lib/billing/prices";
import { subscriptionNote } from "@/lib/billing/status";
import type { Subscription } from "@/lib/db/subscription";

const stripeSub = (overrides: Partial<Subscription> = {}): Subscription => ({
  status: "active",
  source: "stripe",
  billingInterval: "month",
  stripeCustomerId: "cus_1",
  currentPeriodEnd: "2027-01-03T12:00:00Z",
  cancelAtPeriodEnd: false,
  ...overrides,
});

describe("subscriptionNote", () => {
  it("says nothing on Free", () => {
    expect(subscriptionNote(null)).toBeNull();
  });

  it("says when Pro renews", () => {
    expect(subscriptionNote(stripeSub())).toBe("Renews monthly on Jan 3, 2027.");
    expect(subscriptionNote(stripeSub({ billingInterval: "year" }))).toBe(
      "Renews yearly on Jan 3, 2027.",
    );
  });

  it("says when a canceled subscription ends", () => {
    expect(subscriptionNote(stripeSub({ cancelAtPeriodEnd: true }))).toBe(
      "Canceled. You keep Pro until Jan 3, 2027.",
    );
  });

  it("asks for a new card when a payment failed", () => {
    expect(subscriptionNote(stripeSub({ status: "past_due" }))).toMatch(/Update your card/);
  });

  it("labels complimentary Pro", () => {
    expect(subscriptionNote(stripeSub({ source: "comp", currentPeriodEnd: null }))).toBe(
      "Complimentary Pro.",
    );
  });

  it("says nothing about ended subscriptions", () => {
    expect(subscriptionNote(stripeSub({ status: "canceled" }))).toBeNull();
  });
});

describe("parseInterval", () => {
  it("accepts year and defaults anything else to month", () => {
    expect(parseInterval("year")).toBe("year");
    expect(parseInterval("month")).toBe("month");
    expect(parseInterval("weekly")).toBe("month");
    expect(parseInterval(null)).toBe("month");
  });
});
