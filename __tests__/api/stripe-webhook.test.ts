// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/stripe/webhook/route";
import { getStripe } from "@/lib/billing/stripe";
import { syncSubscription } from "@/lib/billing/sync";

vi.mock("@/lib/billing/stripe", () => ({ getStripe: vi.fn() }));
vi.mock("@/lib/billing/sync", () => ({ syncSubscription: vi.fn() }));

const constructEvent = vi.fn();
const retrieve = vi.fn();
const sync = vi.mocked(syncSubscription);

function post(body = "{}", signature = "t=1,v1=abc") {
  return POST(
    new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body,
      headers: { "stripe-signature": signature },
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test");
  constructEvent.mockReset();
  retrieve.mockReset();
  sync.mockReset();
  vi.mocked(getStripe).mockReturnValue({
    webhooks: { constructEvent },
    subscriptions: { retrieve },
  } as never);
  retrieve.mockResolvedValue({ id: "sub_1", status: "active" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/stripe/webhook", () => {
  it("verifies the signature against the raw body", async () => {
    constructEvent.mockReturnValue({ type: "invoice.paid", data: { object: {} } });
    await post('{"raw":true}', "t=1,v1=sig");
    expect(constructEvent).toHaveBeenCalledWith('{"raw":true}', "t=1,v1=sig", "whsec_test");
  });

  it("rejects requests with a bad signature without touching the database", async () => {
    constructEvent.mockImplementation(() => {
      throw new Error("No signatures found");
    });
    expect((await post()).status).toBe(400);
    expect(sync).not.toHaveBeenCalled();
  });

  it("refuses to run without a signing secret", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect((await post()).status).toBe(500);
    expect(constructEvent).not.toHaveBeenCalled();
  });

  it.each([
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
  ])("saves the subscription's current state on %s", async (type) => {
    constructEvent.mockReturnValue({ type, data: { object: { id: "sub_1", status: "stale" } } });
    const response = await post();
    expect(response.status).toBe(200);
    expect(retrieve).toHaveBeenCalledWith("sub_1");
    expect(sync).toHaveBeenCalledWith({ id: "sub_1", status: "active" });
  });

  it("acknowledges other events without doing anything", async () => {
    constructEvent.mockReturnValue({ type: "invoice.paid", data: { object: {} } });
    expect((await post()).status).toBe(200);
    expect(sync).not.toHaveBeenCalled();
  });

  it("answers 500 when saving fails, so Stripe retries", async () => {
    constructEvent.mockReturnValue({
      type: "customer.subscription.updated",
      data: { object: { id: "sub_1" } },
    });
    sync.mockRejectedValue(new Error("db down"));
    expect((await post()).status).toBe(500);
  });
});
