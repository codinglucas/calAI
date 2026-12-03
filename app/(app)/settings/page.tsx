import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { getProfile } from "@/lib/db/profile";
import { openBillingPortal } from "@/app/(app)/billing/actions";
import { Button } from "@/components/ui/Button";
import { subscriptionNote } from "@/lib/billing/status";
import { getSubscription } from "@/lib/db/subscription";
import { DAILY_ANALYSES, PLAN_NAMES, planFromSubscription } from "@/lib/plans";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Settings</h1>
      <Suspense fallback={<div className="bg-border/60 h-64 animate-pulse rounded-2xl" />}>
        <Settings />
      </Suspense>
      <Suspense fallback={<div className="bg-border/60 mt-6 h-20 animate-pulse rounded-2xl" />}>
        <PlanSummary searchParams={searchParams} />
      </Suspense>
      <Link href="/privacy" className="text-muted mt-6 text-center text-sm underline">
        Privacy Policy
      </Link>
    </>
  );
}

async function Settings() {
  const profile = await getProfile();
  const timeZones = Intl.supportedValuesOf("timeZone");
  // Keep the saved zone selectable even if this runtime lists it differently
  // (e.g. "UTC" or an old alias).
  if (!timeZones.includes(profile.timezone)) {
    timeZones.unshift(profile.timezone);
  }

  return (
    <SettingsForm
      dailyCalorieGoal={profile.dailyCalorieGoal}
      macroGoals={profile.macroGoals}
      timezone={profile.timezone}
      timeZones={timeZones}
    />
  );
}

async function PlanSummary({ searchParams }: Pick<PageProps<"/settings">, "searchParams">) {
  const [{ checkout }, subscription] = await Promise.all([searchParams, getSubscription()]);
  const plan = planFromSubscription(subscription);
  const note = subscriptionNote(subscription);
  // Stripe sends the user back before its webhook has always arrived.
  const awaitingWebhook = checkout === "success" && plan === "free";

  return (
    <section
      aria-labelledby="plan-heading"
      className="bg-card border-border mt-6 flex flex-col gap-3 rounded-2xl border p-4"
    >
      <div>
        <h2 id="plan-heading" className="text-sm font-medium">
          Plan: {PLAN_NAMES[plan]}
        </h2>
        <p className="text-muted mt-1 text-sm">
          {plan === "free"
            ? `${DAILY_ANALYSES.free} photo analyses a day. Manual entry is unlimited.`
            : "Unlimited photo analyses."}
        </p>
        {note && <p className="mt-1 text-sm">{note}</p>}
        {checkout === "success" && plan === "pro" && (
          <p role="status" className="text-accent mt-1 text-sm">
            Welcome to Pro! Thanks for subscribing.
          </p>
        )}
        {awaitingWebhook && (
          <p role="status" className="mt-1 text-sm">
            Payment received. Your plan updates within a minute; refresh this page to see it.
          </p>
        )}
      </div>
      {subscription?.stripeCustomerId ? (
        <form action={openBillingPortal}>
          <Button type="submit" variant="secondary" className="w-full">
            Manage billing
          </Button>
        </form>
      ) : (
        plan === "free" && (
          <Link
            href="/pricing"
            className="bg-accent text-accent-foreground flex h-12 items-center justify-center rounded-xl font-medium"
          >
            Upgrade to Pro
          </Link>
        )
      )}
    </section>
  );
}
