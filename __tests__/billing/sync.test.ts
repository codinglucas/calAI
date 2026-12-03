// @vitest-environment node
import type Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import { subscriptionRow } from "@/lib/billing/sync";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

function subscription(overrides: Partial<Stripe.Subscription> = {}) {
  return {
    id: "sub_1",
    customer: "cus_1",
    status: "active",
    metadata: { user_id: "user-1" },
    cancel_at_period_end: false,
    cancel_at: null,
    items: {
      data: [{ current_period_end: 1_800_000_000, price: { recurring: { interval: "year" } } }],
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

describe("subscriptionRow", () => {
  it("copies what the app needs from a Stripe subscription", () => {
    expect(subscriptionRow(subscription())).toMatchObject({
      user_id: "user-1",
      plan: "pro",
      status: "active",
      source: "stripe",
      billing_interval: "year",
      stripe_customer_id: "cus_1",
      stripe_subscription_id: "sub_1",
      current_period_end: "2027-01-15T08:00:00.000Z",
      cancel_at_period_end: false,
    });
  });

  it("reads an expanded customer object", () => {
    const row = subscriptionRow(
      subscription({ customer: { id: "cus_2" } as unknown as Stripe.Customer }),
    );
    expect(row?.stripe_customer_id).toBe("cus_2");
  });

  it("keeps Stripe's status, so ended subscriptions fall back to Free", () => {
    expect(subscriptionRow(subscription({ status: "canceled" }))?.status).toBe("canceled");
  });

  it.each([
    ["the flag", { cancel_at_period_end: true }],
    ["a cancel date", { cancel_at: 1_800_000_000 }],
  ])("marks a scheduled cancellation given as %s", (_, overrides) => {
    expect(subscriptionRow(subscription(overrides))?.cancel_at_period_end).toBe(true);
  });

  it("skips subscriptions the app's checkout didn't create", () => {
    expect(subscriptionRow(subscription({ metadata: {} }))).toBeNull();
  });
});
