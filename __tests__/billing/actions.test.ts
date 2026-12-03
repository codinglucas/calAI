// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openBillingPortal, startCheckout } from "@/app/(app)/billing/actions";
import { requireUser } from "@/lib/auth";
import { getStripe } from "@/lib/billing/stripe";
import { getSubscription, type Subscription } from "@/lib/db/subscription";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
}));
vi.mock("@/lib/auth", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/db/subscription", () => ({ getSubscription: vi.fn() }));
vi.mock("@/lib/billing/stripe", () => ({ getStripe: vi.fn() }));
vi.mock("@/lib/url", () => ({ getRequestOrigin: vi.fn(async () => "https://calai.test") }));

const createCheckout = vi.fn();
const createPortal = vi.fn();
const listPrices = vi.fn();
const subscription = vi.mocked(getSubscription);

const form = (interval: string) => {
  const data = new FormData();
  data.set("interval", interval);
  return data;
};

const ended: Subscription = {
  status: "canceled",
  source: "stripe",
  billingInterval: "month",
  stripeCustomerId: "cus_old",
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
};

beforeEach(() => {
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1", email: "a@example.com" });
  subscription.mockReset();
  subscription.mockResolvedValue(null);
  createCheckout.mockReset();
  createCheckout.mockResolvedValue({ url: "https://checkout.stripe.com/c/1" });
  createPortal.mockReset();
  createPortal.mockResolvedValue({ url: "https://billing.stripe.com/p/1" });
  listPrices.mockReset();
  listPrices.mockImplementation(async ({ lookup_keys }: { lookup_keys: string[] }) => ({
    data: [{ id: `price_${lookup_keys[0]}` }],
  }));
  vi.mocked(getStripe).mockReturnValue({
    checkout: { sessions: { create: createCheckout } },
    billingPortal: { sessions: { create: createPortal } },
    prices: { list: listPrices },
  } as never);
});

describe("startCheckout", () => {
  it("sends a Free user to Stripe Checkout with their user id attached", async () => {
    await expect(startCheckout(form("year"))).rejects.toThrow(
      "redirect:https://checkout.stripe.com/c/1",
    );
    expect(createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        line_items: [{ price: "price_pro_yearly", quantity: 1 }],
        customer_email: "a@example.com",
        client_reference_id: "user-1",
        subscription_data: { metadata: { user_id: "user-1" } },
        success_url: "https://calai.test/settings?checkout=success",
        cancel_url: "https://calai.test/pricing",
      }),
    );
  });

  it("uses the monthly price for anything but year", async () => {
    await expect(startCheckout(form("lifetime"))).rejects.toThrow("redirect:");
    expect(listPrices).toHaveBeenCalledWith({ lookup_keys: ["pro_monthly"], active: true });
  });

  it("reuses the Stripe customer of an ended subscription", async () => {
    subscription.mockResolvedValue(ended);
    await expect(startCheckout(form("month"))).rejects.toThrow("redirect:");
    expect(createCheckout.mock.calls[0][0]).toMatchObject({
      customer: "cus_old",
      customer_email: undefined,
    });
  });

  it("doesn't start a second subscription for a Pro user", async () => {
    subscription.mockResolvedValue({ ...ended, status: "active" });
    await expect(startCheckout(form("month"))).rejects.toThrow("redirect:/settings");
    expect(createCheckout).not.toHaveBeenCalled();
  });
});

describe("openBillingPortal", () => {
  it("opens the portal for the user's own Stripe customer", async () => {
    subscription.mockResolvedValue({ ...ended, status: "active" });
    await expect(openBillingPortal()).rejects.toThrow("redirect:https://billing.stripe.com/p/1");
    expect(createPortal).toHaveBeenCalledWith({
      customer: "cus_old",
      return_url: "https://calai.test/settings",
    });
  });

  it("sends users without a Stripe customer to pricing", async () => {
    await expect(openBillingPortal()).rejects.toThrow("redirect:/pricing");
    expect(createPortal).not.toHaveBeenCalled();
  });
});
