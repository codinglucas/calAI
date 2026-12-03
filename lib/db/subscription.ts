import { cache } from "react";
import { requireUser } from "@/lib/auth";
import { type Plan, planFromSubscription } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user's plan. Cached per request. RLS lets users read only
 * their own subscription, and nobody but the server can write one.
 */
export const getPlan = cache(async (): Promise<Plan> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    throw new Error(`Couldn't load your plan: ${error.message}`);
  }
  return planFromSubscription(data);
});
