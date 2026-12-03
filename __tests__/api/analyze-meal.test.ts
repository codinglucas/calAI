// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/analyze-meal/route";
import { analyzeMeal } from "@/lib/ai/analyzeMeal";
import { getCurrentUser } from "@/lib/auth";
import { getPlan } from "@/lib/db/subscription";
import { releaseAnalysis, reserveAnalysis } from "@/lib/db/usage";

vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/db/usage", () => ({ reserveAnalysis: vi.fn(), releaseAnalysis: vi.fn() }));
vi.mock("@/lib/db/subscription", () => ({ getPlan: vi.fn() }));
vi.mock("@/lib/ai/analyzeMeal", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/analyzeMeal")>()),
  analyzeMeal: vi.fn(),
}));
vi.mock("@/lib/ai/providers/gemini", () => ({ geminiVision: vi.fn() }));
vi.mock("@/lib/ai/providers/anthropic", () => ({ anthropicVision: vi.fn() }));

const analyze = vi.mocked(analyzeMeal);
const currentUser = vi.mocked(getCurrentUser);
const reserve = vi.mocked(reserveAnalysis);
const release = vi.mocked(releaseAnalysis);
const plan = vi.mocked(getPlan);

function post(fields: Record<string, string | File> = {}) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  return POST(new Request("http://localhost/api/analyze-meal", { method: "POST", body }));
}

const photo = (type = "image/jpeg", size = 10) =>
  new File([new Uint8Array(size)], "meal.jpg", { type });

beforeEach(() => {
  analyze.mockReset();
  currentUser.mockReset();
  currentUser.mockResolvedValue({ id: "user-1", email: "a@example.com" });
  analyze.mockResolvedValue({ ok: true, analysis: { items: [], notes: "" } });
  reserve.mockReset();
  reserve.mockResolvedValue({ ok: true, id: "reservation-1", used: 1 });
  release.mockReset();
  plan.mockReset();
  plan.mockResolvedValue("free");
});

const rice = {
  name: "White rice",
  grams: 150,
  kcal: 195,
  protein_g: 4,
  carbs_g: 42,
  fat_g: 0.4,
  confidence: "high" as const,
};

describe("POST /api/analyze-meal", () => {
  it("rejects signed-out requests before any AI call", async () => {
    currentUser.mockResolvedValue(null);
    const response = await post({ photo: photo() });
    expect(response.status).toBe(401);
    expect(analyze).not.toHaveBeenCalled();
    expect(reserve).not.toHaveBeenCalled();
  });

  it("needs a photo", async () => {
    expect((await post()).status).toBe(400);
    expect((await post({ photo: photo("image/jpeg", 0) })).status).toBe(400);
    expect(analyze).not.toHaveBeenCalled();
  });

  it("rejects other file types", async () => {
    expect((await post({ photo: photo("application/pdf") })).status).toBe(415);
    expect(analyze).not.toHaveBeenCalled();
    expect(reserve).not.toHaveBeenCalled();
  });

  it("rejects photos over 5 MB", async () => {
    const response = await post({ photo: photo("image/jpeg", 5 * 1024 * 1024 + 1) });
    expect(response.status).toBe(413);
    expect(analyze).not.toHaveBeenCalled();
  });

  it("analyzes a valid photo as a meal by default", async () => {
    const response = await post({ photo: photo() });
    expect(response.status).toBe(200);
    expect(analyze.mock.calls[0][1]).toBe("meal");
    expect(analyze.mock.calls[0][0].mediaType).toBe("image/jpeg");
  });

  it("uses label mode only when asked, and treats anything else as a meal", async () => {
    await post({ photo: photo(), mode: "label" });
    await post({ photo: photo(), mode: "whatever" });
    expect(analyze.mock.calls.map((call) => call[1])).toEqual(["label", "meal"]);
  });

  it("returns a friendly message when analysis fails", async () => {
    analyze.mockResolvedValue({ ok: false, reason: "unavailable" });
    const response = await post({ photo: photo() });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Photo analysis isn't available right now. Enter the meal manually or try later.",
    });
  });
});

describe("daily limit", () => {
  it("reserves an analysis against the free limit before calling the AI", async () => {
    await post({ photo: photo(), mode: "label" });
    expect(reserve).toHaveBeenCalledWith("label", 2);
    expect(reserve.mock.invocationCallOrder[0]).toBeLessThan(analyze.mock.invocationCallOrder[0]);
  });

  it("uses Pro's higher limit for Pro users", async () => {
    plan.mockResolvedValue("pro");
    reserve.mockResolvedValue({ ok: true, id: "reservation-1", used: 3 });
    analyze.mockResolvedValue({ ok: true, analysis: { items: [rice], notes: "" } });
    const response = await post({ photo: photo() });
    expect(reserve).toHaveBeenCalledWith("meal", 50);
    expect(await response.json()).toMatchObject({ ok: true, remaining: 47 });
  });

  it("fails closed when the plan can't be loaded", async () => {
    plan.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post({ photo: photo() })).status).toBe(503);
    expect(reserve).not.toHaveBeenCalled();
    expect(analyze).not.toHaveBeenCalled();
  });

  it("stops at the limit without calling the AI", async () => {
    reserve.mockResolvedValue({ ok: false, used: 2 });
    const response = await post({ photo: photo() });
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ ok: false, limitReached: true });
    expect(analyze).not.toHaveBeenCalled();
  });

  it("counts an analysis that found food and says how many are left", async () => {
    analyze.mockResolvedValue({ ok: true, analysis: { items: [rice], notes: "" } });
    const response = await post({ photo: photo() });
    expect(await response.json()).toMatchObject({ ok: true, remaining: 1 });
    expect(release).not.toHaveBeenCalled();
  });

  it("gives the analysis back when no food is found", async () => {
    const response = await post({ photo: photo() });
    expect(await response.json()).toMatchObject({ ok: true, remaining: 2 });
    expect(release).toHaveBeenCalledWith("reservation-1");
  });

  it("gives the analysis back when the AI fails", async () => {
    analyze.mockResolvedValue({ ok: false, reason: "invalid_output" });
    expect((await post({ photo: photo() })).status).toBe(502);
    expect(release).toHaveBeenCalledWith("reservation-1");
  });

  it("gives the analysis back when the AI call throws", async () => {
    analyze.mockRejectedValue(new Error("boom"));
    await expect(post({ photo: photo() })).rejects.toThrow("boom");
    expect(release).toHaveBeenCalledWith("reservation-1");
  });

  it("fails closed when the count can't be checked", async () => {
    reserve.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await post({ photo: photo() });
    expect(response.status).toBe(503);
    expect(analyze).not.toHaveBeenCalled();
  });
});
