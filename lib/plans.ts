// What each plan allows. Pure code, safe to import from client components.

export type Plan = "free" | "pro";

/**
 * AI photo analyses (meals and labels together) allowed per day. Pro's cap
 * is only there to stop abuse; normal use never reaches it.
 */
export const DAILY_ANALYSES: Record<Plan, number> = { free: 2, pro: 50 };

export const PLAN_NAMES: Record<Plan, string> = { free: "Free", pro: "Pro" };

/**
 * Stripe statuses that keep Pro. past_due is included because Stripe keeps
 * retrying the card for a while; the subscription ends if every retry fails.
 */
const PRO_STATUSES = new Set(["active", "trialing", "past_due"]);

/** The plan a subscription row gives, or free without one. */
export function planFromSubscription(subscription: { status: string } | null): Plan {
  return subscription && PRO_STATUSES.has(subscription.status) ? "pro" : "free";
}

/** Analyses left today, never below zero. */
export function analysesLeft(used: number, plan: Plan) {
  return Math.max(0, DAILY_ANALYSES[plan] - used);
}

export function dailyLimitMessage(plan: Plan) {
  const limit = DAILY_ANALYSES[plan];
  return plan === "free"
    ? `You've used your ${limit} free photo analyses for today. They reset at midnight; you can still enter meals manually.`
    : `You've reached today's limit of ${limit} photo analyses. It resets at midnight; you can still enter meals manually.`;
}
