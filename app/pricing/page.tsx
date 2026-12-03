import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { startCheckout } from "@/app/(app)/billing/actions";
import { Button } from "@/components/ui/Button";
import { getCurrentUser } from "@/lib/auth";
import { type BillingInterval, PRO_PRICES } from "@/lib/billing/prices";
import { getPlan } from "@/lib/db/subscription";
import { DAILY_ANALYSES } from "@/lib/plans";

export const metadata: Metadata = { title: "Pricing" };

const INTERVALS: BillingInterval[] = ["year", "month"];

// Public, so visitors can see prices before signing up (see lib/routes.ts).
export default function PricingPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-10">
      <Link href="/" className="text-accent text-lg font-bold tracking-tight">
        calAI
      </Link>

      <header>
        <h1 className="text-2xl font-semibold">Pricing</h1>
        <p className="text-muted mt-1 text-sm">
          Manual logging is free and unlimited on every plan.
        </p>
      </header>

      <section className="border-border rounded-2xl border p-5" aria-labelledby="free-heading">
        <h2 id="free-heading" className="font-semibold">
          Free
        </h2>
        <ul className="text-muted mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>{DAILY_ANALYSES.free} photo or nutrition label analyses a day</li>
          <li>Calorie and macro goals, 30-day history</li>
        </ul>
      </section>

      <section
        className="border-accent bg-card rounded-2xl border-2 p-5"
        aria-labelledby="pro-heading"
      >
        <h2 id="pro-heading" className="font-semibold">
          Pro
        </h2>
        <ul className="text-muted mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>Unlimited photo and nutrition label analyses</li>
          <li>Everything in Free</li>
        </ul>
        <Suspense fallback={<div className="bg-border/60 mt-4 h-28 animate-pulse rounded-xl" />}>
          <ProActions />
        </Suspense>
      </section>

      <p className="text-muted text-xs leading-relaxed">
        Prices in US dollars. Pro renews automatically at the same price each month or year until
        you cancel. You can cancel anytime in Settings, and you keep Pro until the end of the period
        you paid for. Payments are processed by Stripe. See our{" "}
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
        .
      </p>
    </main>
  );
}

async function ProActions() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="mt-4 flex flex-col gap-3">
        <PriceList />
        <Link
          href="/login?next=/pricing"
          className="bg-accent text-accent-foreground flex h-12 items-center justify-center rounded-xl font-medium"
        >
          Log in to upgrade
        </Link>
      </div>
    );
  }

  if ((await getPlan()) === "pro") {
    return (
      <p className="mt-4 text-sm">
        You&apos;re on Pro.{" "}
        <Link href="/settings" className="text-accent font-medium">
          Manage it in Settings →
        </Link>
      </p>
    );
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      {INTERVALS.map((interval) => (
        <form key={interval} action={startCheckout}>
          <input type="hidden" name="interval" value={interval} />
          <Button
            type="submit"
            variant={interval === "year" ? "primary" : "secondary"}
            className="w-full justify-between"
          >
            <span>
              {PRO_PRICES[interval].label}: {PRO_PRICES[interval].perMonth}/month
            </span>
            <span className="text-sm opacity-80">{PRO_PRICES[interval].billed}</span>
          </Button>
        </form>
      ))}
    </div>
  );
}

function PriceList() {
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {INTERVALS.map((interval) => (
        <li key={interval}>
          <span className="font-medium">
            {PRO_PRICES[interval].label}: {PRO_PRICES[interval].perMonth}/month
          </span>{" "}
          <span className="text-muted">({PRO_PRICES[interval].billed})</span>
        </li>
      ))}
    </ul>
  );
}
