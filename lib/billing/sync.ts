import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

type SubscriptionInsert = Database["public"]["Tables"]["subscriptions"]["Insert"];

const idOf = (value: string | { id: string }) => (typeof value === "string" ? value : value.id);

/**
 * The subscriptions row for a Stripe subscription. Checkout puts the app's
 * user id in the subscription's metadata, so every event can be matched to
 * a user.
 */
export function subscriptionRow(subscription: Stripe.Subscription): SubscriptionInsert | null {
  const userId = subscription.metadata.user_id;
  if (!userId) return null;

  const item = subscription.items.data[0];
  const interval = item?.price.recurring?.interval;
  return {
    user_id: userId,
    plan: "pro",
    status: subscription.status,
    source: "stripe",
    billing_interval: interval === "month" || interval === "year" ? interval : null,
    stripe_customer_id: idOf(subscription.customer),
    stripe_subscription_id: subscription.id,
    current_period_end: item ? new Date(item.current_period_end * 1000).toISOString() : null,
    // The portal cancels at period end; newer API versions may express that
    // as a cancel_at date instead of the flag.
    cancel_at_period_end: subscription.cancel_at_period_end || subscription.cancel_at !== null,
    updated_at: new Date().toISOString(),
  };
}

/** Copies a Stripe subscription into the subscriptions table. */
export async function syncSubscription(subscription: Stripe.Subscription) {
  const row = subscriptionRow(subscription);
  if (!row) {
    // Not created by the app's checkout (for example, made by hand in the
    // Stripe dashboard). Nothing to link it to.
    console.warn(`syncSubscription: ${subscription.id} has no user_id metadata; skipped`);
    return;
  }
  const { error } = await createAdminClient()
    .from("subscriptions")
    .upsert(row, { onConflict: "user_id" });
  if (error) {
    throw new Error(`Couldn't save subscription ${subscription.id}: ${error.message}`);
  }
}
