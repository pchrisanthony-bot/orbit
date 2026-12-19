import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MoneyClient, type Tab } from "@/components/money-client";
import { PageHeader } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getPlanContext, getTransactionsForMonth } from "@/lib/server/plan";
import { formatINR, monthLabel } from "@/lib/format";

export const metadata: Metadata = { title: "My Money" };
export const dynamic = "force-dynamic";

export default async function MoneyPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const context = getPlanContext(user.id);
  if (!context) redirect("/onboarding");

  const params = await searchParams;
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab: Tab =
    rawTab === "budgets" || rawTab === "spend" || rawTab === "statement" ? rawTab : "plan";
  const transactions = getTransactionsForMonth(user.id, context.monthKey);

  return (
    <div>
      <PageHeader
        eyebrow="My Money"
        title="Your plan, your rules — recalculated live."
        subtitle={`Safe to spend is ${formatINR(context.summary.availableToSpend)} for ${monthLabel(context.monthKey)}. Edit income or expenses, split your category budgets, or log what you've spent.`}
      />
      <MoneyClient
        initialProfile={context.profile}
        allocation={context.allocation}
        customAllocation={context.customAllocation}
        transactions={transactions}
        monthKey={context.monthKey}
        initialTab={initialTab}
      />
    </div>
  );
}
