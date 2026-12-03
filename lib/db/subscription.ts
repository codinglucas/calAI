import { cache } from "react";
import { requireUser } from "@/lib/auth";
import { type Plan, planFromSubscription } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export type Subscription = {
  status: string;
  source: "stripe" | "comp";
  billingInterval: "month" | "year" | null;
  stripeCustomerId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
};

/**
 * The signed-in user's subscription row, or null on Free. Cached per request.
 * RLS lets users read only their own row, and nobody but the server writes it.
 */
export const getSubscription = cache(async (): Promise<Subscription | null> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select(
      "status, source, billing_interval, stripe_customer_id, current_period_end, cancel_at_period_end",
    )
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    throw new Error(`Couldn't load your plan: ${error.message}`);
  }
  if (!data) return null;
  return {
    status: data.status,
    source: data.source === "comp" ? "comp" : "stripe",
    billingInterval:
      data.billing_interval === "month" || data.billing_interval === "year"
        ? data.billing_interval
        : null,
    stripeCustomerId: data.stripe_customer_id,
    currentPeriodEnd: data.current_period_end,
    cancelAtPeriodEnd: data.cancel_at_period_end,
  };
});

/** The signed-in user's plan. */
export async function getPlan(): Promise<Plan> {
  return planFromSubscription(await getSubscription());
}
