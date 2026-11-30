// What each plan allows. Only the free plan exists so far; Pro arrives with
// billing.

/** AI photo analyses (meals and labels together) a free user gets per day. */
export const FREE_DAILY_ANALYSES = 2;

/** Analyses left today, never below zero. */
export function analysesLeft(used: number, dailyLimit = FREE_DAILY_ANALYSES) {
  return Math.max(0, dailyLimit - used);
}

export const DAILY_LIMIT_MESSAGE = `You've used your ${FREE_DAILY_ANALYSES} free photo analyses for today. They reset at midnight; you can still enter meals manually.`;
