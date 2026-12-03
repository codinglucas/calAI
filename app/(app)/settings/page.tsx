import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { getProfile } from "@/lib/db/profile";
import { getPlan } from "@/lib/db/subscription";
import { DAILY_ANALYSES, PLAN_NAMES } from "@/lib/plans";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Settings</h1>
      <Suspense fallback={<div className="bg-border/60 h-64 animate-pulse rounded-2xl" />}>
        <Settings />
      </Suspense>
      <Suspense fallback={<div className="bg-border/60 mt-6 h-20 animate-pulse rounded-2xl" />}>
        <PlanSummary />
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

async function PlanSummary() {
  const plan = await getPlan();
  return (
    <section
      aria-labelledby="plan-heading"
      className="bg-card border-border mt-6 rounded-2xl border p-4"
    >
      <h2 id="plan-heading" className="text-sm font-medium">
        Plan: {PLAN_NAMES[plan]}
      </h2>
      <p className="text-muted mt-1 text-sm">
        {plan === "free"
          ? `${DAILY_ANALYSES.free} photo analyses a day. Manual entry is unlimited.`
          : "Unlimited photo analyses."}
      </p>
    </section>
  );
}
