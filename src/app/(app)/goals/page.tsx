import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GoalsClient } from "@/components/goals-client";
import { PageHeader } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { formatINR } from "@/lib/format";
import { getPlanContext } from "@/lib/server/plan";

export const metadata: Metadata = { title: "Goals & Savings" };
export const dynamic = "force-dynamic";

export default async function GoalsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const context = getPlanContext(user.id);
  if (!context) redirect("/onboarding");

  return (
    <div>
      <PageHeader
        eyebrow="Goals & Savings"
        title="Pay yourself first — then let the plan do the rest."
        subtitle={`Your plan already protects ${formatINR(context.summary.savings.plannedSavings)} of monthly savings plus a ${formatINR(context.summary.safetyBuffer)} buffer. Here's how close each goal and your emergency fund are, and what it takes to get there.`}
      />
      <GoalsClient
        profile={context.profile}
        emergency={context.emergency}
        goalPlans={context.goalPlans}
        planSummary={{
          reliableIncome: context.summary.income.reliable,
          essentials: context.summary.essentials.total,
          debt: context.summary.debt.total,
          plannedSavings: context.summary.savings.plannedSavings,
          safetyBuffer: context.summary.safetyBuffer,
          availableToSpend: context.summary.availableToSpend,
          flexiblePool: context.allocation.pool,
          savingsRatePct: context.summary.savings.savingsRatePct,
        }}
        monthKey={context.monthKey}
      />
    </div>
  );
}
