"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { parseInterval, PRICE_LOOKUP_KEYS } from "@/lib/billing/prices";
import { getStripe } from "@/lib/billing/stripe";
import { getSubscription } from "@/lib/db/subscription";
import { planFromSubscription } from "@/lib/plans";
import { getRequestOrigin } from "@/lib/url";

/**
 * Sends the user to Stripe Checkout for Pro, monthly or yearly. Stripe hosts
 * the card form; the webhook records the subscription once it's paid.
 */
export async function startCheckout(formData: FormData) {
  const user = await requireUser();
  const subscription = await getSubscription();
  if (planFromSubscription(subscription) === "pro") {
    // Already subscribed: changing plans happens in the billing portal.
    redirect("/settings");
  }

  const stripe = getStripe();
  const interval = parseInterval(formData.get("interval"));
  const prices = await stripe.prices.list({
    lookup_keys: [PRICE_LOOKUP_KEYS[interval]],
    active: true,
  });
  const price = prices.data[0];
  if (!price) {
    throw new Error(
      `No active Stripe price "${PRICE_LOOKUP_KEYS[interval]}". Run scripts/stripe-setup.mjs.`,
    );
  }

  // Reuse the Stripe customer of an ended subscription, so their history stays together.
  const customer = subscription?.stripeCustomerId ?? undefined;
  const origin = await getRequestOrigin();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: price.id, quantity: 1 }],
    customer,
    customer_email: customer ? undefined : (user.email ?? undefined),
    client_reference_id: user.id,
    subscription_data: { metadata: { user_id: user.id } },
    success_url: `${origin}/settings?checkout=success`,
    cancel_url: `${origin}/pricing`,
  });
  if (!session.url) {
    throw new Error("Stripe didn't return a checkout URL.");
  }
  redirect(session.url);
}

/** Opens Stripe's billing portal: cancel, switch monthly/yearly, update the card, invoices. */
export async function openBillingPortal() {
  await requireUser();
  const subscription = await getSubscription();
  if (!subscription?.stripeCustomerId) {
    redirect("/pricing");
  }
  const origin = await getRequestOrigin();
  const session = await getStripe().billingPortal.sessions.create({
    customer: subscription.stripeCustomerId,
    return_url: `${origin}/settings`,
  });
  redirect(session.url);
}
