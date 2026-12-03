import type { Subscription } from "@/lib/db/subscription";

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));

/** One line about a subscription's state for Settings, or null when there's nothing to say. */
export function subscriptionNote(subscription: Subscription | null): string | null {
  if (!subscription) return null;
  if (subscription.source === "comp") return "Complimentary Pro.";

  const end = subscription.currentPeriodEnd && formatDate(subscription.currentPeriodEnd);
  switch (subscription.status) {
    case "past_due":
      return "Your last payment didn't go through. Update your card to keep Pro.";
    case "active":
    case "trialing":
      if (!end) return null;
      if (subscription.cancelAtPeriodEnd) return `Canceled. You keep Pro until ${end}.`;
      return `Renews ${subscription.billingInterval === "year" ? "yearly" : "monthly"} on ${end}.`;
    default:
      return null;
  }
}
