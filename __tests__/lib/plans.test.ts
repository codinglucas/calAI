import { describe, expect, it } from "vitest";
import { analysesLeft, FREE_DAILY_ANALYSES } from "@/lib/plans";

describe("analysesLeft", () => {
  it("counts down from the free limit", () => {
    expect(FREE_DAILY_ANALYSES).toBe(2);
    expect(analysesLeft(0)).toBe(2);
    expect(analysesLeft(1)).toBe(1);
    expect(analysesLeft(2)).toBe(0);
  });

  it("never goes below zero", () => {
    expect(analysesLeft(5)).toBe(0);
  });

  it("uses another limit when given one", () => {
    expect(analysesLeft(3, 50)).toBe(47);
  });
});
