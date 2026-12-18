import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { calculateFinancials } from "@/lib/engine/finance";
import type { FinancialProfile } from "@/lib/engine/types";
import { formatINR } from "@/lib/format";
import { getGoals, getProfile, saveProfile } from "@/lib/server/plan";
import { createNotification } from "@/lib/server/portfolio";
import { profileUpdateSchema } from "@/lib/validation";

/** Saves the full financial profile. Used by onboarding and My Money. */
export async function PUT(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, profileUpdateSchema);
  if ("response" in parsed) return parsed.response;

  const profile = parsed.data.profile as FinancialProfile;
  const complete = parsed.data.complete;
  const reliable = profile.monthlyTakeHome + profile.additionalIncome;

  if (complete && reliable <= 0) {
    return jsonError("Add your monthly take-home pay (or reliable additional income) before finishing onboarding.", 400);
  }
  if (profile.savingsMode === "percent" && profile.savingsValue > 100) {
    return jsonError("Your savings percentage can't be more than 100% of income.", 400);
  }

  const before = getProfile(auth.user.id);
  const wasComplete = Boolean(before?.complete);

  saveProfile(auth.user.id, profile, complete === undefined ? undefined : { complete });

  const nowComplete = Boolean(getProfile(auth.user.id)?.complete);
  const goals = getGoals(auth.user.id);
  const summary = calculateFinancials(profile, goals);

  if (complete === true && !wasComplete) {
    createNotification({
      userId: auth.user.id,
      title: "Your ORBIT plan is live",
      message: summary.isOvercommitted
        ? `Your essentials, EMIs, savings and buffer exceed reliable income by ${formatINR(summary.shortfall)} this month. Review your plan in My Money to free up room.`
        : `You have ${formatINR(summary.availableToSpend)} safe to spend after essentials, EMIs, ${formatINR(summary.savings.plannedSavings)} planned savings and a ${formatINR(summary.safetyBuffer)} buffer.`,
      type: "system",
      href: "/dashboard",
    });
  }

  return jsonOk({
    complete: nowComplete,
    summary: {
      reliableIncome: summary.income.reliable,
      availableToSpend: summary.availableToSpend,
      plannedSavings: summary.savings.plannedSavings,
      isOvercommitted: summary.isOvercommitted,
    },
  });
}
