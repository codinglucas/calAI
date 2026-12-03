import type Stripe from "stripe";
import { getStripe } from "@/lib/billing/stripe";
import { syncSubscription } from "@/lib/billing/sync";

const SUBSCRIPTION_EVENTS = new Set<Stripe.Event["type"]>([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

/**
 * Stripe calls this when a subscription starts, changes or ends. The
 * signature proves the request came from Stripe; anything else gets a 400.
 * This is the only code that writes the subscriptions table.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("stripe webhook: STRIPE_WEBHOOK_SECRET is missing");
    return Response.json({ error: "Webhook not configured" }, { status: 500 });
  }

  const stripe = getStripe();
  // The signature covers the exact bytes Stripe sent, so read the raw body.
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      request.headers.get("stripe-signature") ?? "",
      secret,
    );
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (SUBSCRIPTION_EVENTS.has(event.type)) {
    // Events can arrive out of order, so fetch the subscription's current
    // state instead of trusting the event's copy.
    const { id } = event.data.object as Stripe.Subscription;
    try {
      await syncSubscription(await stripe.subscriptions.retrieve(id));
    } catch (error) {
      console.error(error);
      // A 500 makes Stripe retry later.
      return Response.json({ error: "Couldn't save the subscription" }, { status: 500 });
    }
  }

  return Response.json({ received: true });
}
