import type { AnalysisMode } from "@/lib/ai/analyzeMeal";
import { createClient } from "@/lib/supabase/server";

// Counts AI analyses per user per day (in their profile time zone). The table
// is hidden from users; these database functions are the only way in.

export type Reservation = { ok: true; id: string; used: number } | { ok: false; used: number };

/**
 * Reserves one analysis for today, unless the user already used `dailyLimit`.
 * Concurrent requests from one user are counted one at a time.
 */
export async function reserveAnalysis(
  mode: AnalysisMode,
  dailyLimit: number,
): Promise<Reservation> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("reserve_analysis", { p_mode: mode, p_daily_limit: dailyLimit })
    .single();
  if (error) {
    throw new Error(`Couldn't check your analyses for today: ${error.message}`);
  }
  return data.analysis_id
    ? { ok: true, id: data.analysis_id, used: data.used }
    : { ok: false, used: data.used };
}

/** Gives a reservation back, so a failed or empty analysis doesn't count. */
export async function releaseAnalysis(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("release_analysis", { p_analysis_id: id });
  if (error) {
    // The user loses one analysis for today; not worth failing the request.
    console.error(`releaseAnalysis: ${error.message}`);
  }
}

/** Analyses the signed-in user has used today. */
export async function getAnalysesUsedToday(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("analyses_used_today");
  if (error) {
    throw new Error(`Couldn't check your analyses for today: ${error.message}`);
  }
  return data;
}
