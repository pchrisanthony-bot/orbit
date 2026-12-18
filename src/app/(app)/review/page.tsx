import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  CircleAlert,
  Info,
  Lightbulb,
  ListPlus,
  PiggyBank,
  Scale,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { ChartLegend, PlanVsActualChart } from "@/components/charts";
import { buttonClasses } from "@/components/button-classes";
import {
  Badge,
  Card,
  EmptyState,
  InlineNote,
  PageHeader,
  Progress,
  SectionTitle,
  Stat,
  type BadgeTone,
} from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { addMonths, cn, formatINR, formatPercent, monthLabel, previousMonthKey, timeAgo, toMonthKey } from "@/lib/format";
import { generateInsights } from "@/lib/intelligence/insights";
import { buildMonthlyReview, type ReviewCategoryRow } from "@/lib/intelligence/review";
import { getPlanContext, getTransactionsForMonth } from "@/lib/server/plan";

export const metadata: Metadata = { title: "Monthly Review" };
export const dynamic = "force-dynamic";

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const STATUS_META: Record<ReviewCategoryRow["status"], { label: string; tone: BadgeTone }> = {
  over: { label: "Over plan", tone: "coral" },
  under: { label: "Under plan", tone: "mint" },
  on_budget: { label: "On plan", tone: "cyan" },
  unused: { label: "No spending", tone: "neutral" },
};

function nextMonthKey(monthKey: string): string {
  return toMonthKey(addMonths(new Date(`${monthKey}-01T00:00:00`), 1));
}

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const context = getPlanContext(user.id);
  if (!context) redirect("/onboarding");

  const params = await searchParams;
  const raw = Array.isArray(params.month) ? params.month[0] : params.month;
  const currentMonthKey = context.monthKey;
  const selectedMonth = raw && MONTH_RE.test(raw) && raw <= currentMonthKey ? raw : currentMonthKey;
  const prevOfSelected = previousMonthKey(selectedMonth);
  const nextOfSelected = nextMonthKey(selectedMonth);
  const canGoNext = nextOfSelected <= currentMonthKey;

  const transactions = getTransactionsForMonth(user.id, selectedMonth);
  const previousTransactions = getTransactionsForMonth(user.id, prevOfSelected);

  const review = buildMonthlyReview({
    monthKey: selectedMonth,
    currentMonthKey,
    transactions,
    previousMonthTransactions: previousTransactions,
    allocation: context.allocation,
    plan: {
      income: context.summary.income.reliable,
      essentials: context.summary.essentials.total,
      debt: context.summary.debt.total,
      savings: context.summary.savings.plannedSavings,
      safetyBuffer: context.summary.safetyBuffer,
      flexiblePool: context.allocation.pool,
    },
  });

  const chartData = review.categories.map((category) => ({
    label: category.label.length > 11 ? category.label.split(" ")[0] : category.label,
    planned: category.planned,
    actual: category.actual,
  }));

  const recentActivity = (() => {
    if (review.hasActivity) return null;
    // Fall back to the most recent month that has recorded transactions, so a
    // new month never looks broken right after the calendar turns.
    const row = getDb()
      .prepare("SELECT occurred_on FROM transactions WHERE user_id = ? ORDER BY occurred_on DESC, created_at DESC LIMIT 1")
      .get(user.id) as { occurred_on: string } | undefined;
    if (!row) return null;
    const latestMonth = row.occurred_on.slice(0, 7);
    if (!MONTH_RE.test(latestMonth) || latestMonth === selectedMonth) return null;
    return latestMonth;
  })();

  const previousMonth = review.previous;
  const insights = generateInsights({
    profile: context.profile,
    summary: context.summary,
    allocation: context.allocation,
    goals: context.goals,
    goalPlans: context.goalPlans,
    currentTransactions: transactions,
    previousTransactions,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Monthly Review"
        title={`${review.monthName} in numbers.`}
        subtitle="Planned versus actual, using the transactions you've recorded and your current plan. Nothing is estimated from accounts ORBIT can't see."
        actions={
          <div className="flex items-center gap-1.5 rounded-xl border border-line bg-navy-900/60 p-1">
            <Link
              href={`/review?month=${prevOfSelected}`}
              className={buttonClasses("ghost", "icon", "size-8")}
              aria-label={`View ${monthLabel(prevOfSelected)}`}
            >
              <ArrowLeft className="size-4" />
            </Link>
            <span className="num inline-flex items-center gap-1.5 px-2 text-sm font-semibold text-ink">
              <CalendarRange className="size-3.5 text-brand" /> {review.monthName}
            </span>
            {canGoNext ? (
              <Link
                href={`/review?month=${nextOfSelected}`}
                className={buttonClasses("ghost", "icon", "size-8")}
                aria-label={`View ${monthLabel(nextOfSelected)}`}
              >
                <ArrowRight className="size-4" />
              </Link>
            ) : (
              <span className={buttonClasses("ghost", "icon", "size-8 pointer-events-none opacity-30")} aria-disabled>
                <ArrowRight className="size-4" />
              </span>
            )}
          </div>
        }
      />

      {!review.hasActivity ? (
        <>
          <EmptyState
            icon={CalendarRange}
            title={`Nothing recorded in ${review.monthName} yet`}
            body={
              review.isCurrentMonth
                ? "Log a lifestyle expense or contribute to a goal, and this review will fill in planned-versus-actual for every category."
                : "No transactions were recorded in this month, so there's no actual spending to compare with your plan."
            }
            action={
              <Link href="/money?tab=spend" className={buttonClasses("primary", "md")}>
                <ListPlus className="size-4" /> Log spending in My Money
              </Link>
            }
          />
          {recentActivity ? (
            <InlineNote tone="info" icon={Info}>
              Your most recent recorded activity is in {monthLabel(recentActivity)}.{" "}
              <Link href={`/review?month=${recentActivity}`} className="font-semibold text-brand underline-offset-2 hover:underline">
                Open that month&apos;s review
              </Link>
              .
            </InlineNote>
          ) : null}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title="What your plan reserves each month"
              subtitle={`Baseline from your current plan. Actuals will be compared against this once you log activity in ${review.monthName}.`}
              icon={Scale}
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Reliable income" value={formatINR(review.plan.income)} icon={Wallet} tone="brand" />
              <Stat label="Essentials" value={formatINR(review.plan.essentials)} sub="Housing, food, commute, protection" />
              <Stat label="EMIs & debt" value={formatINR(review.plan.debt)} sub="Paid before lifestyle" />
              <Stat
                label="Savings + buffer"
                value={formatINR(review.plan.savings + review.plan.safetyBuffer)}
                sub={`Safe to spend pool ${formatINR(review.plan.flexiblePool)}`}
                tone="positive"
                icon={PiggyBank}
              />
            </div>
          </Card>
          <p className="text-[0.7rem] leading-relaxed text-dim">
            Plan figures reflect your current saved plan ({timeAgo(context.profileUpdatedAt)}), not a historical snapshot from{" "}
            {review.monthName}. If you changed income, rent or goals since then, planned amounts here use today&apos;s plan.
          </p>
        </>
      ) : (
        <>
          {/* Summary stats */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="Essentials recorded"
              value={formatINR(review.actual.essentials)}
              sub={
                <>
                  Planned {formatINR(review.plan.essentials)} ·{" "}
                  <span className={review.variance.essentials > 0 ? "text-amber" : "text-mint"}>
                    {review.variance.essentials > 0
                      ? `${formatINR(review.variance.essentials)} over`
                      : `${formatINR(Math.abs(review.variance.essentials))} under`}
                  </span>
                </>
              }
              tone={review.variance.essentials > 0 ? "warning" : "default"}
              icon={Wallet}
            />
            <Stat
              label="Flexible lifestyle"
              value={formatINR(review.actual.lifestyle)}
              sub={
                <>
                  Pool {formatINR(review.plan.flexiblePool)} ·{" "}
                  <span className={review.variance.lifestyle > 0 ? "text-amber" : "text-mint"}>
                    {review.variance.lifestyle > 0
                      ? `${formatINR(review.variance.lifestyle)} over`
                      : `${formatINR(Math.abs(review.variance.lifestyle))} unspent`}
                  </span>
                </>
              }
              tone={review.variance.lifestyle > 0 ? "warning" : "brand"}
              icon={ShoppingBag}
            />
            <Stat
              label="Savings recorded"
              value={formatINR(review.actual.savings)}
              sub={
                <>
                  Target {formatINR(review.plan.savings)} ·{" "}
                  <span className={review.variance.savings >= 0 ? "text-mint" : "text-amber"}>
                    {review.variance.savings >= 0
                      ? `${formatINR(review.variance.savings)} ahead`
                      : `${formatINR(Math.abs(review.variance.savings))} to go`}
                  </span>
                </>
              }
              tone={review.variance.savings >= 0 ? "positive" : "warning"}
              icon={PiggyBank}
            />
            <Stat
              label="Demo purchases"
              value={formatINR(review.actual.purchases)}
              sub={`${review.actual.purchaseCount} purchase${review.actual.purchaseCount === 1 ? "" : "s"} · included in lifestyle`}
              icon={TrendingDown}
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
            {/* Chart */}
            <Card className="p-5 sm:p-6">
              <SectionTitle
                title="Planned vs actual by category"
                subtitle="Each flexible category's allocation for the month compared with lifestyle spending you logged in it."
                icon={Scale}
                action={
                  <Badge tone={review.isCurrentMonth ? "cyan" : "outline"}>
                    {review.isCurrentMonth ? "Month in progress" : "Completed month"}
                  </Badge>
                }
              />
              <ChartLegend
                items={[
                  { label: "Planned allocation", color: "rgba(148,168,196,0.45)" },
                  { label: "Actual recorded", color: "#67E8F9" },
                ]}
              />
              <div className="mt-2">
                <PlanVsActualChart data={chartData} height={290} />
              </div>
              <p className="mt-2 text-[0.7rem] leading-relaxed text-dim">
                {review.transactionCount} transaction{review.transactionCount === 1 ? "" : "s"} recorded in {review.monthName}
                {review.isCurrentMonth ? " so far" : ""}. Hover or tap bars for exact amounts.
              </p>
            </Card>

            {/* Observations */}
            <Card className="p-5 sm:p-6">
              <SectionTitle
                title="What the numbers say"
                subtitle="Observations generated only from recorded transactions compared with your plan."
                icon={Lightbulb}
              />
              {review.observations.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-sm leading-relaxed text-muted">
                  No notable variances in {review.monthName}. Recorded activity is in line with your plan.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {review.observations.map((observation, index) => (
                    <li
                      key={index}
                      className={cn(
                        "flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm leading-relaxed",
                        observation.tone === "warning"
                          ? "border-amber/20 bg-amber/[0.05] text-amber/90"
                          : observation.tone === "positive"
                            ? "border-mint/20 bg-mint/[0.045] text-mint/90"
                            : "border-line bg-white/[0.02] text-muted",
                      )}
                    >
                      {observation.tone === "warning" ? (
                        <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden />
                      ) : observation.tone === "positive" ? (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint" aria-hidden />
                      ) : (
                        <Info className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                      )}
                      <span>{observation.text}</span>
                    </li>
                  ))}
                </ul>
              )}

              {insights.length > 0 ? (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-[0.68rem] font-semibold tracking-[0.16em] text-dim uppercase">Broader plan notes</p>
                  <ul className="mt-2.5 space-y-2">
                    {insights.slice(0, 4).map((insight) => (
                      <li key={insight.id} className="text-xs leading-relaxed text-muted">
                        <span className="font-semibold text-ink">{insight.title}.</span> {insight.body}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Card>
          </div>

          {/* Category table */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title="Category-by-category"
              subtitle="Positive variance means you stayed under the allocation; negative means you went over."
              icon={ListPlus}
              action={
                <Link href="/money?tab=budgets" className={buttonClasses("secondary", "sm")}>
                  Adjust budgets <ArrowRight className="size-3.5" />
                </Link>
              }
            />
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[660px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-[0.66rem] font-semibold tracking-[0.12em] text-dim uppercase">
                    <th className="px-2 py-2.5">Category</th>
                    <th className="px-2 py-2.5 text-right">Planned</th>
                    <th className="px-2 py-2.5 text-right">Actual</th>
                    <th className="px-2 py-2.5 text-right">Variance</th>
                    <th className="px-2 py-2.5">Status</th>
                    <th className="w-40 px-2 py-2.5">Used</th>
                  </tr>
                </thead>
                <tbody>
                  {review.categories.map((category) => {
                    const meta = STATUS_META[category.status];
                    const usedPct = category.planned > 0 ? Math.min(100, (category.actual / category.planned) * 100) : category.actual > 0 ? 100 : 0;
                    return (
                      <tr key={category.key} className="border-b border-line/70 last:border-0">
                        <td className="px-2 py-3">
                          <span className="flex items-center gap-2 font-medium text-ink">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ background: category.color }} />
                            {category.label}
                          </span>
                        </td>
                        <td className="num px-2 py-3 text-right text-muted">{formatINR(category.planned)}</td>
                        <td className="num px-2 py-3 text-right font-semibold text-ink">{formatINR(category.actual)}</td>
                        <td
                          className={cn(
                            "num px-2 py-3 text-right font-medium",
                            category.variance < 0 ? "text-coral" : category.variance > 0 ? "text-mint" : "text-dim",
                          )}
                        >
                          {category.variance > 0 ? "+" : category.variance < 0 ? "−" : ""}
                          {formatINR(Math.abs(category.variance))}
                        </td>
                        <td className="px-2 py-3">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td className="px-2 py-3">
                          <Progress
                            value={usedPct}
                            className="h-1.5"
                            color={category.status === "over" ? "#FF7878" : category.color}
                            label={`${category.label} used`}
                          />
                          <span className="num mt-1 block text-right text-[0.66rem] text-dim">
                            {category.actual > 0 && category.planned > 0 ? `${Math.round((category.actual / category.planned) * 100)}%` : category.actual > 0 ? "No budget" : "—"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Previous month comparison */}
          {previousMonth ? (
            <Card className="p-5 sm:p-6">
              <SectionTitle
                title={`Compared with ${monthLabel(prevOfSelected)}`}
                subtitle={
                  previousMonth.hasData
                    ? "Recorded essentials, lifestyle and savings in the previous month."
                    : "Nothing was recorded last month yet, so there's no comparison to draw."
                }
                icon={TrendingUp}
              />
              {previousMonth.hasData ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  <ComparisonCard
                    label="Essentials"
                    current={review.actual.essentials}
                    previous={previousMonth.essentials}
                    goodWhen="down"
                  />
                  <ComparisonCard
                    label="Lifestyle spending"
                    current={review.actual.lifestyle}
                    previous={previousMonth.lifestyle}
                    goodWhen="down"
                  />
                  <ComparisonCard
                    label="Savings recorded"
                    current={review.actual.savings}
                    previous={previousMonth.savings}
                    goodWhen="up"
                  />
                </div>
              ) : (
                <Link href={`/review?month=${prevOfSelected}`} className={buttonClasses("secondary", "sm")}>
                  View {monthLabel(prevOfSelected)} <ArrowRight className="size-3.5" />
                </Link>
              )}
            </Card>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Link href="/money?tab=spend" className={buttonClasses("primary", "md")}>
              <ListPlus className="size-4" /> Log more spending
            </Link>
            <Link href="/shopping" className={buttonClasses("secondary", "md")}>
              <ShoppingBag className="size-4" /> Check what fits now
            </Link>
            <Link href="/assistant" className={buttonClasses("ghost", "md")}>
              Ask ORBIT about this month <ArrowRight className="size-4" />
            </Link>
          </div>

          <p className="text-[0.7rem] leading-relaxed text-dim">
            Plan figures compare against your current saved plan ({timeAgo(context.profileUpdatedAt)}), not a historical snapshot
            from {review.monthName}. ORBIT only counts transactions you&apos;ve recorded here — essentials are logged through
            goal contributions, savings and lifestyle spending, not bank feeds.
          </p>
        </>
      )}
    </div>
  );
}

function ComparisonCard({
  label,
  current,
  previous,
  goodWhen,
}: {
  label: string;
  current: number;
  previous: number;
  goodWhen: "up" | "down";
}) {
  const diff = current - previous;
  const pct = previous > 0 ? Math.abs(diff / previous) * 100 : null;
  const flat = Math.abs(diff) < 1;
  const good = goodWhen === "down" ? diff < 0 : diff > 0;
  return (
    <div className="rounded-2xl border border-line bg-white/[0.02] p-4">
      <p className="text-[0.68rem] font-semibold tracking-[0.14em] text-dim uppercase">{label}</p>
      <p className="font-display num mt-1.5 text-2xl font-semibold text-ink">{formatINR(current)}</p>
      <p className="num mt-1 text-xs text-muted">vs {formatINR(previous)} last month</p>
      <p className={cn("mt-2 inline-flex items-center gap-1 text-xs font-semibold", flat ? "text-dim" : good ? "text-mint" : "text-amber")}>
        {flat ? (
          <>
            <Scale className="size-3.5" /> No change
          </>
        ) : diff > 0 ? (
          <>
            <TrendingUp className="size-3.5" /> +{formatINR(diff)}
            {pct !== null ? ` (${formatPercent(pct, { decimals: 1 })})` : ""}
          </>
        ) : (
          <>
            <TrendingDown className="size-3.5" /> −{formatINR(Math.abs(diff))}
            {pct !== null ? ` (${formatPercent(pct, { decimals: 1 })})` : ""}
          </>
        )}
      </p>
    </div>
  );
}
