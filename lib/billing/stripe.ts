import Stripe from "stripe";

// Server-only: reads the Stripe secret key. Import it from server actions and
// route handlers, never from a client component.

let client: Stripe | null = null;

/** The Stripe client, created on first use so builds and tests don't need the key. */
export function getStripe() {
  if (!client) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new Error("STRIPE_SECRET_KEY is missing. Add it to .env.local.");
    }
    client = new Stripe(key);
  }
  return client;
}
