import { describe, expect, it } from "vitest";
import { analysesLeft, DAILY_ANALYSES, dailyLimitMessage, planFromSubscription } from "@/lib/plans";

describe("planFromSubscription", () => {
  it("is free without a subscription", () => {
    expect(planFromSubscription(null)).toBe("free");
  });

  it.each(["active", "trialing", "past_due"])("is Pro while %s", (status) => {
    expect(planFromSubscription({ status })).toBe("pro");
  });

  it.each(["canceled", "unpaid", "incomplete", "incomplete_expired", "paused"])(
    "falls back to free when %s",
    (status) => {
      expect(planFromSubscription({ status })).toBe("free");
    },
  );
});

describe("analysesLeft", () => {
  it("counts down from each plan's limit", () => {
    expect(DAILY_ANALYSES).toEqual({ free: 2, pro: 50 });
    expect(analysesLeft(0, "free")).toBe(2);
    expect(analysesLeft(1, "free")).toBe(1);
    expect(analysesLeft(2, "free")).toBe(0);
    expect(analysesLeft(3, "pro")).toBe(47);
  });

  it("never goes below zero", () => {
    expect(analysesLeft(5, "free")).toBe(0);
  });
});

describe("dailyLimitMessage", () => {
  it("names each plan's limit", () => {
    expect(dailyLimitMessage("free")).toMatch(/used your 2 free photo analyses/);
    expect(dailyLimitMessage("pro")).toMatch(/limit of 50 photo analyses/);
  });
});
