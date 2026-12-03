// Creates calAI's Stripe catalog: the Pro product, its monthly and yearly
// prices, and the customer portal settings. Safe to run again: it finds what
// already exists by lookup key and only creates what's missing.
//
//   node --env-file=.env.local scripts/stripe-setup.mjs
//
// Uses STRIPE_SECRET_KEY, so it sets up whichever mode the key belongs to
// (test or live). Prints only IDs, never keys.

import Stripe from "stripe";

const SITE_URL = process.env.SITE_URL ?? "https://cal-ai-eight-virid.vercel.app";

// Keep in sync with PRICE_LOOKUP_KEYS in lib/billing/prices.ts.
const PRICES = [
  { lookupKey: "pro_monthly", interval: "month", amount: 499, nickname: "Pro monthly" },
  { lookupKey: "pro_yearly", interval: "year", amount: 3588, nickname: "Pro yearly" },
];

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error("STRIPE_SECRET_KEY is missing. Add it to .env.local.");
  process.exit(1);
}
const stripe = new Stripe(key);
console.log(`Mode: ${key.startsWith("sk_live_") ? "LIVE" : "test"}`);

// Product: found through its prices, or by metadata. Listing is used instead
// of search, whose index lags a few seconds behind new products.
const existing = await stripe.prices.list({
  lookup_keys: PRICES.map((p) => p.lookupKey),
  active: true,
});
let productId = existing.data[0] ? String(existing.data[0].product) : null;
if (!productId) {
  for await (const candidate of stripe.products.list({ active: true, limit: 100 })) {
    if (candidate.metadata.app === "calai") {
      productId = candidate.id;
      break;
    }
  }
}
// Stripe needs a tax code to work out sales tax (and Managed Payments
// refuses checkout without one): consumer software as a service.
const TAX_CODE = "txcd_10103000";
if (!productId) {
  const created = await stripe.products.create({
    name: "calAI Pro",
    description: "Unlimited photo and nutrition label analyses.",
    tax_code: TAX_CODE,
    metadata: { app: "calai" },
  });
  productId = created.id;
} else {
  await stripe.products.update(productId, { tax_code: TAX_CODE });
}
console.log(`Product: ${productId} (tax code ${TAX_CODE})`);

// Prices
const priceIds = [];
for (const spec of PRICES) {
  let price = existing.data.find((p) => p.lookup_key === spec.lookupKey);
  if (!price) {
    price = await stripe.prices.create({
      product: productId,
      currency: "usd",
      unit_amount: spec.amount,
      recurring: { interval: spec.interval },
      lookup_key: spec.lookupKey,
      nickname: spec.nickname,
    });
  }
  priceIds.push(price.id);
  console.log(
    `Price ${spec.lookupKey}: ${price.id} ($${price.unit_amount / 100}/${spec.interval})`,
  );
}

// Customer portal: cancel at period end, switch monthly/yearly, update card,
// see invoices.
const portalFeatures = {
  customer_update: { enabled: false },
  invoice_history: { enabled: true },
  payment_method_update: { enabled: true },
  subscription_cancel: { enabled: true, mode: "at_period_end" },
  subscription_update: {
    enabled: true,
    default_allowed_updates: ["price"],
    proration_behavior: "create_prorations",
    products: [{ product: productId, prices: priceIds }],
  },
};
const configs = await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 });
const portal = configs.data[0]
  ? await stripe.billingPortal.configurations.update(configs.data[0].id, {
      features: portalFeatures,
    })
  : await stripe.billingPortal.configurations.create({
      business_profile: { privacy_policy_url: `${SITE_URL}/privacy` },
      features: portalFeatures,
    });
console.log(`Portal configuration: ${portal.id} (default: ${portal.is_default})`);
