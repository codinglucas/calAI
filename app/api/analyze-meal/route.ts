import {
  ANALYZABLE_IMAGE_TYPES,
  type AnalyzableImageType,
  analyzeMeal,
  type MealAnalysis,
  MAX_IMAGE_BYTES,
} from "@/lib/ai/analyzeMeal";
import { getCurrentUser } from "@/lib/auth";
import { getPlan } from "@/lib/db/subscription";
import { releaseAnalysis, reserveAnalysis } from "@/lib/db/usage";
import { analysesLeft, DAILY_ANALYSES, dailyLimitMessage } from "@/lib/plans";

// A vision call usually takes a few seconds; leave room for the retry.
export const maxDuration = 60;

/** `remaining` is how many analyses the user has left today after this one. */
export type AnalyzeMealResponse =
  | { ok: true; analysis: MealAnalysis; remaining: number }
  | { ok: false; error: string; limitReached?: true };

const json = (body: AnalyzeMealResponse, status = 200) => Response.json(body, { status });

const errorMessages = {
  invalid_output: "We couldn't read the result for this photo. Try again or enter it manually.",
  refused: "We can't analyze this photo. Try another one or enter the meal manually.",
  unavailable: "Photo analysis isn't available right now. Enter the meal manually or try later.",
} as const;

/**
 * POST multipart/form-data with a `photo` file and an optional `mode` ("label"
 * to read a nutrition label, otherwise a meal). Each plan allows
 * DAILY_ANALYSES a day; failed and empty analyses don't count.
 *
 * The photo is read into memory, sent to the AI provider, and dropped when the
 * request ends: it is never written to disk, the database or storage, and
 * never logged.
 */
export async function POST(request: Request) {
  // proxy.ts doesn't redirect /api/*, so the route checks the session itself.
  const user = await getCurrentUser();
  if (!user) {
    return json({ ok: false, error: "Log in to analyze photos." }, 401);
  }

  const formData = await request.formData().catch(() => null);
  const photo = formData?.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return json({ ok: false, error: "Choose a photo first." }, 400);
  }
  if (!ANALYZABLE_IMAGE_TYPES.includes(photo.type as AnalyzableImageType)) {
    return json({ ok: false, error: "Use a JPEG, PNG or WebP photo." }, 415);
  }
  if (photo.size > MAX_IMAGE_BYTES) {
    return json({ ok: false, error: "That photo is too large. Try a smaller one." }, 413);
  }

  const mode = formData?.get("mode") === "label" ? "label" : "meal";
  let plan, reservation;
  try {
    plan = await getPlan();
    reservation = await reserveAnalysis(mode, DAILY_ANALYSES[plan]);
  } catch (error) {
    console.error(error);
    return json({ ok: false, error: errorMessages.unavailable }, 503);
  }
  if (!reservation.ok) {
    return json({ ok: false, error: dailyLimitMessage(plan), limitReached: true }, 429);
  }

  // Only answers with food in them count; anything else gives the analysis back.
  let counted = false;
  try {
    const result = await analyzeMeal(
      {
        data: Buffer.from(await photo.arrayBuffer()),
        mediaType: photo.type as AnalyzableImageType,
      },
      mode,
    );
    if (!result.ok) {
      return json({ ok: false, error: errorMessages[result.reason] }, 502);
    }
    counted = result.analysis.items.length > 0;
    const used = counted ? reservation.used : reservation.used - 1;
    return json({ ok: true, analysis: result.analysis, remaining: analysesLeft(used, plan) });
  } finally {
    if (!counted) await releaseAnalysis(reservation.id);
  }
}
