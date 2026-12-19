import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarRange,
  CheckCircle2,
  CircleAlert,
  FileSpreadsheet,
  FlaskConical,
  Lightbulb,
  PiggyBank,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingDown,
  Wallet,
} from "lucide-react";
import { AllocationDonut } from "@/components/charts";
import { SafeImage } from "@/components/safe-image";
import { QuickAsk } from "@/components/quick-ask";
import { buttonClasses } from "@/components/button-classes";
import {
  Badge,
  Card,
  Progress,
  SectionTitle,
  Stat,
  type BadgeTone,
} from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { generateInsights } from "@/lib/intelligence/insights";
import {
  cn,
  formatDateShort,
  formatINR,
  formatPercent,
  getGreeting,
  monthLabel,
  previousMonthKey,
} from "@/lib/format";
import { getProductViews } from "@/lib/server/catalog";
import { getPlanContext, getTransactionsForMonth } from "@/lib/server/plan";
import { DEMO_DISCLOSURE } from "@/lib/constants";

export const dynamic = "force-dynamic";

const GOAL_TONE: Record<string, BadgeTone> = {
  achieved: "mint",
  on_track: "cyan",
  behind: "amber",
  needs_plan: "neutral",
};

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const context = getPlanContext(user.id);
  if (!context) redirect("/onboarding");

  const { profile, summary, allocation, goalPlans, emergency, goals, monthKey } = context;
  const currentTransactions = getTransactionsForMonth(user.id, monthKey);
  const previousTransactions = getTransactionsForMonth(user.id, previousMonthKey(monthKey));

  const insights = generateInsights({
    profile,
    summary,
    allocation,
    goals,
    goalPlans,
    currentTransactions,
    previousTransactions,
  });

  const { products } = getProductViews(user.id);
  const buyNowPicks = products
    .filter((product) => product.budget.fits && product.recommendation.action === "BUY_NOW")
    .sort((a, b) => b.rankScore - a.rankScore)
    .slice(0, 3);
  const waitPicks = products
    .filter((product) => product.recommendation.action === "WAIT" || product.recommendation.action === "TRACK_PRICE")
    .slice(0, 3);

  const reliable = Math.max(0, summary.income.reliable);
  const share = (value: number) => (reliable > 0 ? Math.min(100, (value / reliable) * 100) : 0);
  const breakdown = [
    { label: "Essentials", value: summary.essentials.total, color: "#5F7FA8" },
    { label: "EMIs", value: summary.debt.total, color: "#8B7CFF" },
    { label: "Savings", value: summary.savings.plannedSavings, color: "#39D5B5" },
    { label: "Buffer", value: summary.safetyBuffer, color: "#F5B942" },
    { label: "Safe to spend", value: summary.availableToSpend, color: "#67E8F9" },
  ];
  const activeGoals = goalPlans.filter((plan) => plan.status !== "achieved").slice(0, 2);
  const donutData = allocation.categories.map((category) => ({
    name: category.label,
    value: category.allocated,
    color: category.color,
  }));

  return (
    <div className="space-y-8">
      {/* Greeting */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[0.7rem] font-semibold tracking-[0.2em] text-brand uppercase">
            {getGreeting()} · {monthLabel(monthKey)}
          </p>
          <h1 className="font-display mt-1.5 text-2xl font-semibold text-ink sm:text-[2rem] sm:leading-tight">
            {user.name.split(" ")[0]}, here&apos;s what&apos;s true this month.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Your plan is {summary.isOvercommitted ? "over-committed" : "fully funded"} — essentials, EMIs, savings and a{" "}
            {formatINR(summary.safetyBuffer)} buffer are protected before anything is called spendable.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/money" className={buttonClasses("secondary", "md")}>
            <Wallet className="size-4" /> Edit plan
          </Link>
          <Link href="/money?tab=statement" className={buttonClasses("secondary", "md")}>
            <FileSpreadsheet className="size-4" /> Upload statement
          </Link>
          <Link href="/shopping" className={buttonClasses("primary", "md")}>
            <ShoppingBag className="size-4" /> Smart Shopping
          </Link>
        </div>
      </div>

      {/* Hero + headline stats */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Card className="relative overflow-hidden p-5 sm:p-7">
          <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(circle,rgba(103,232,249,0.14),transparent_65%)]" />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-brand uppercase">
                <ShieldCheck className="size-4" aria-hidden /> Safe to spend this month
              </span>
              {summary.isOvercommitted ? (
                <Badge tone="coral" icon={CircleAlert}>
                  Over-committed by {formatINR(summary.shortfall)}
                </Badge>
              ) : (
                <Badge tone="mint" icon={CheckCircle2}>
                  Plan funded
                </Badge>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="font-display num text-[2.6rem] leading-none font-semibold text-ink sm:text-6xl">
                {formatINR(summary.availableToSpend)}
              </p>
              <span className="text-sm text-muted">of {formatINR(summary.income.reliable)} reliable income</span>
            </div>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
              {summary.isOvercommitted
                ? `Your commitments exceed reliable income by ${formatINR(summary.shortfall)}. ORBIT will not call any purchase affordable until you free up room.`
                : `This is what's left after essentials (${formatINR(summary.essentials.total)}), EMIs (${formatINR(summary.debt.total)}), planned savings (${formatINR(summary.savings.plannedSavings)}) and your safety buffer (${formatINR(summary.safetyBuffer)}).`}
            </p>

            <div className="mt-6">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.05]" role="img" aria-label="Where reliable income goes">
                {breakdown.map((segment) =>
                  segment.value > 0 ? (
                    <div key={segment.label} className="h-full" style={{ width: `${share(segment.value)}%`, background: segment.color }} title={`${segment.label}: ${formatINR(segment.value)}`} />
                  ) : null,
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted sm:grid-cols-5">
                {breakdown.map((segment) => (
                  <span key={segment.label} className="flex items-center gap-2">
                    <i className="size-2 shrink-0 rounded-full" style={{ background: segment.color }} />
                    <span className="truncate">{segment.label}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-xs text-dim">
              <span>
                Logged from flexible budgets:{" "}
                <span className="num font-semibold text-ink">
                  {formatINR(allocation.spentTotal)}
                </span>{" "}
                of {formatINR(allocation.pool)} pool · {formatINR(allocation.remainingTotal)} still left
              </span>
              <span>
                Emergency fund{" "}
                <span className="num font-semibold text-ink">{formatINR(emergency.current)}</span> ·{" "}
                {formatPercent(emergency.progressPct)} of {emergency.targetMonths}-month target
              </span>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Stat
            label="Reliable income"
            value={formatINR(summary.income.reliable)}
            sub={summary.income.variable > 0 ? `+${formatINR(summary.income.variable)} variable pay excluded` : "Take-home + reliable extras"}
            tone="brand"
            icon={Wallet}
          />
          <Stat
            label="Essentials"
            value={formatINR(summary.essentials.total)}
            sub={`${reliable > 0 ? formatPercent((summary.essentials.total / reliable) * 100) : "0%"} of income · housing ${formatINR(summary.essentials.housing)}`}
            icon={ShieldCheck}
          />
          <Stat
            label="EMIs & debt"
            value={formatINR(summary.debt.total)}
            sub={summary.debt.total > 0 ? `${summary.debt.lines.length} commitments paid before lifestyle` : "No EMIs — nice"}
            icon={CircleAlert}
          />
          <Stat
            label="Planned savings"
            value={formatINR(summary.savings.plannedSavings)}
            sub={`${formatPercent(summary.savings.savingsRatePct, { decimals: 1 })} of income · includes ${formatINR(summary.savings.commitmentsTotal)} goal/emergency`}
            tone="positive"
            icon={PiggyBank}
          />
        </div>
      </section>

      {/* Allocation + category budgets */}
      <section className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <Card className="p-5 sm:p-6">
          <SectionTitle
            title="Where your flexible pool goes"
            subtitle={`${formatINR(allocation.pool)} safe to spend, split across ten flexible envelopes${allocation.source === "custom" ? " using your custom allocation" : " from your suggested plan"}.`}
            icon={Sparkles}
          />
          <AllocationDonut
            data={donutData}
            centerValue={formatINR(allocation.pool)}
            centerLabel="flexible pool"
            height={230}
          />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
            <span>
              Remaining: <span className="num font-semibold text-mint">{formatINR(allocation.remainingTotal)}</span>
              {allocation.unallocated > 0 ? ` · unallocated ${formatINR(allocation.unallocated)}` : ""}
            </span>
            <Link href="/money" className="inline-flex items-center gap-1 font-semibold text-brand hover:text-cyan-200">
              Tune budgets <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionTitle
            title="Category budgets"
            subtitle="Every category shows what's allocated, what you've logged, and what's genuinely left."
            icon={Wallet}
            action={<Badge tone="outline">Spent {formatINR(allocation.spentTotal)}</Badge>}
          />
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {allocation.categories.map((category) => {
              const over = category.overSpent > 0;
              return (
                <li key={category.key} className="rounded-xl border border-line bg-white/[0.015] px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: category.color }} />
                      <span className="truncate text-sm font-medium text-ink">{category.label}</span>
                    </span>
                    <span
                      className={cn(
                        "num shrink-0 text-xs font-semibold",
                        over ? "text-coral" : category.remaining === 0 && category.allocated > 0 ? "text-amber" : "text-mint",
                      )}
                    >
                      {over ? `−${formatINR(category.overSpent)} over` : `${formatINR(category.remaining)} left`}
                    </span>
                  </div>
                  <Progress
                    value={over ? 100 : category.percentUsed}
                    className="mt-2.5 h-1.5"
                    color={over ? "#FF7878" : category.color}
                    label={`${category.label} budget used`}
                    barClassName={over ? undefined : undefined}
                  />
                  <div className="mt-1.5 flex items-center justify-between text-[0.68rem] text-dim">
                    <span>
                      {formatINR(category.spent)} of {formatINR(category.allocated)}
                    </span>
                    <span className="num">{over ? "100%+" : `${Math.round(category.percentUsed)}%`}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </section>

      {/* Goals + insights */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <SectionTitle
            title="Goals & safety net"
            subtitle="Your emergency fund is tracked separately and never counted as spendable."
            icon={Target}
            action={
              <Link href="/goals" className={buttonClasses("ghost", "sm")}>
                All goals <ArrowRight className="size-3.5" />
              </Link>
            }
          />

          <div className="rounded-2xl border border-mint/20 bg-mint/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                <ShieldCheck className="size-4 text-mint" aria-hidden /> Emergency fund
              </span>
              <Badge tone={emergency.gap === 0 ? "mint" : "outline"}>
                {emergency.gap === 0 ? "Fully funded" : `${formatINR(emergency.gap)} to go`}
              </Badge>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="num text-sm text-muted">
                <span className="font-display text-xl font-semibold text-ink">{formatINR(emergency.current)}</span> of{" "}
                {formatINR(emergency.target)}
              </span>
              <span className="num text-xs font-semibold text-mint">{formatPercent(emergency.progressPct, { decimals: 0 })}</span>
            </div>
            <Progress value={emergency.progressPct} className="mt-2" color="#39D5B5" label="Emergency fund progress" />
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {emergency.targetMonths} months of essentials ({formatINR(emergency.essentialMonthly)}/month).
              {emergency.gap === 0
                ? " This is your protected cushion — not spending money."
                : emergency.monthlyContribution > 0
                  ? ` Adding ${formatINR(emergency.monthlyContribution)}/month gets you there around ${formatDateShort(emergency.completionDate)}.`
                  : " Add a monthly contribution on the Goals page to get a completion date."}
            </p>
          </div>

          <div className="mt-3 space-y-3">
            {activeGoals.length === 0 ? (
              <div className="flex flex-col items-start gap-2 rounded-2xl border border-dashed border-line-strong px-4 py-5 text-sm text-muted">
                <span>No active savings goals yet.</span>
                <Link href="/goals" className={buttonClasses("soft", "sm")}>
                  <Plus className="size-3.5" /> Add a goal
                </Link>
              </div>
            ) : (
              activeGoals.map((goal) => (
                <div key={goal.id} className="rounded-2xl border border-line bg-white/[0.015] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-ink">{goal.name}</span>
                    <Badge tone={GOAL_TONE[goal.status] ?? "neutral"}>{goal.statusLabel}</Badge>
                  </div>
                  <div className="mt-2.5 flex items-baseline justify-between gap-2 text-xs text-muted">
                    <span className="num">
                      <span className="font-semibold text-ink">{formatINR(goal.currentAmount)}</span> of {formatINR(goal.targetAmount)}
                    </span>
                    <span className="num">{formatPercent(goal.progressPct, { decimals: 0 })}</span>
                  </div>
                  <Progress
                    value={goal.progressPct}
                    className="mt-2 h-1.5"
                    color={goal.status === "behind" ? "#F5B942" : "#8B7CFF"}
                    label={`${goal.name} progress`}
                  />
                  <p className="mt-2 text-xs leading-relaxed text-muted">{goal.note}</p>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionTitle
            title="What ORBIT noticed"
            subtitle="Generated from your plan and recorded transactions — never generic filler."
            icon={Lightbulb}
            action={
              <Link href="/review" className={buttonClasses("ghost", "sm")}>
                <CalendarRange className="size-3.5" /> Monthly review
              </Link>
            }
          />
          {insights.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-sm text-muted">
              Nothing unusual to flag yet. Log some spending or set a goal and observations will appear here.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {insights.map((insight) => (
                <li
                  key={insight.id}
                  className={cn(
                    "rounded-2xl border px-4 py-3.5",
                    insight.tone === "warning"
                      ? "border-amber/20 bg-amber/[0.045]"
                      : insight.tone === "positive"
                        ? "border-mint/20 bg-mint/[0.04]"
                        : "border-line bg-white/[0.015]",
                  )}
                >
                  <p className="flex items-start gap-2 text-sm font-semibold text-ink">
                    {insight.tone === "warning" ? (
                      <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden />
                    ) : insight.tone === "positive" ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint" aria-hidden />
                    ) : (
                      <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                    )}
                    {insight.title}
                  </p>
                  {insight.body ? <p className="mt-1 pl-6 text-xs leading-relaxed text-muted">{insight.body}</p> : null}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <Link href="/review" className={buttonClasses("secondary", "sm")}>
              Plan vs actual <ArrowRight className="size-3.5" />
            </Link>
            <Link href="/money" className={buttonClasses("ghost", "sm")}>
              <Plus className="size-3.5" /> Log spending
            </Link>
          </div>
        </Card>
      </section>

      {/* Affordable picks */}
      <section>
        <SectionTitle
          title="Good prices that fit your budget right now"
          subtitle="Demo listings where the observed price is attractive and the full cost fits the remaining category budget. Nothing here dips into savings or your emergency fund."
          icon={TrendingDown}
          action={
            <Link href="/shopping" className={buttonClasses("secondary", "sm")}>
              <ShoppingBag className="size-3.5" /> Browse all
            </Link>
          }
        />
        {buyNowPicks.length === 0 ? (
          <Card className="flex flex-col items-start gap-3 p-5 text-sm text-muted">
            <p>Nothing is both a good observed price and inside your remaining category budgets right now.</p>
            <Link href="/shopping" className={buttonClasses("soft", "sm")}>
              See what fits anyway <ArrowRight className="size-3.5" />
            </Link>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {buyNowPicks.map((product) => (
              <Link
                key={product.id}
                href={`/shopping/${product.id}`}
                className="card card-hover group flex flex-col overflow-hidden"
              >
                <div className="relative h-36 overflow-hidden bg-navy-950/60">
                  <SafeImage src={product.imageUrl} alt={product.name} label={product.brand} />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-mint px-2.5 py-0.5 text-[0.65rem] font-bold tracking-wide text-navy-950 uppercase">
                      {product.recommendation.label}
                    </span>
                    <Badge tone="cyan" className="bg-navy-950/80 backdrop-blur">
                      Fits {product.budget.label}
                    </Badge>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-[0.68rem] font-semibold tracking-wide text-dim uppercase">{product.brand}</p>
                  <h3 className="font-display mt-0.5 line-clamp-2 text-base leading-snug font-semibold text-ink group-hover:text-brand">
                    {product.name}
                  </h3>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-display num text-xl font-semibold text-ink">{formatINR(product.currentPrice)}</span>
                    <span className="text-xs text-muted">
                      {product.bestListing.shippingCost === 0 ? "free delivery" : `+ ${formatINR(product.bestListing.shippingCost)} delivery`}
                    </span>
                  </div>
                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted">
                    {product.recommendation.reasons[0]}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
                    <span className="text-muted">
                      Leaves <span className="num font-semibold text-mint">{formatINR(product.budget.remainingAfter)}</span> in {product.budget.label}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-brand">
                      View <ArrowUpRight className="size-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
        {waitPicks.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-white/[0.015] px-4 py-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber">
              <BellRing className="size-3.5" /> Worth watching, not rushing:
            </span>
            {waitPicks.map((product) => (
              <Link key={product.id} href={`/shopping/${product.id}`} className="text-muted underline-offset-2 hover:text-ink hover:underline">
                {product.name} · {formatINR(product.currentPrice)} ({product.recommendation.label})
              </Link>
            ))}
          </div>
        ) : null}
        <p className="mt-3 flex items-start gap-2 text-[0.68rem] leading-relaxed text-dim">
          <FlaskConical className="mt-0.5 size-3 shrink-0 text-amber" aria-hidden />
          {DEMO_DISCLOSURE}. Product names, prices and 90-day histories are simulated demo data, not live retailer offers.
        </p>
      </section>

      {/* Quick ask */}
      <section>
        <Card className="p-5 sm:p-6">
          <SectionTitle
            title="Ask ORBIT"
            subtitle="Straight answers calculated from your plan, spending and the demo price engine."
            icon={Sparkles}
            action={
              <Link href="/assistant" className={buttonClasses("ghost", "sm")}>
                Open full assistant <ArrowRight className="size-3.5" />
              </Link>
            }
          />
          <QuickAsk userName={user.name} />
        </Card>
      </section>
    </div>
  );
}
