"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  FileSpreadsheet,
  ListPlus,
  PiggyBank,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  CommuteFields,
  DebtFields,
  FoodFields,
  HousingFields,
  IncomeFields,
  LifestyleFields,
  PreferenceFields,
  SavingsFields,
} from "@/components/profile-fields";
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  EmptyState,
  Field,
  InlineNote,
  Input,
  Progress,
  RupeeInput,
  Segmented,
  Select,
} from "@/components/ui";
import { useToast } from "@/components/toast";
import { api } from "@/lib/client/api";
import { BUDGET_CATEGORIES, type BudgetCategoryKey } from "@/lib/constants";
import { calculateFinancials } from "@/lib/engine/finance";
import { getAllocationForUser, weightsFromAmounts } from "@/lib/engine/budgets";
import type { BudgetAllocationView, FinancialProfile, WeightMap } from "@/lib/engine/types";
import type { TransactionRecord } from "@/lib/server/plan";
import { StatementImporter } from "@/components/statement-importer";
import { cn, formatDateShort, formatINR, monthLabel, toDateKey } from "@/lib/format";

type Tab = "plan" | "budgets" | "spend" | "statement";

const TABS: { value: Tab; label: string; icon: typeof Wallet }[] = [
  { value: "plan", label: "Plan & income", icon: SlidersHorizontal },
  { value: "budgets", label: "Category budgets", icon: Wallet },
  { value: "spend", label: "Log spending", icon: ListPlus },
  { value: "statement", label: "Statement & cash", icon: FileSpreadsheet },
];

const SECTION_ICONS: Record<string, typeof Wallet> = {};

function PlanSection({
  title,
  hint,
  defaultOpen = false,
  children,
}: {
  title: string;
  hint?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white/[0.015]">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.025]"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink">{title}</span>
          {hint ? <span className="mt-0.5 block text-xs text-muted">{hint}</span> : null}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-dim transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? <div className="border-t border-line px-4 py-4 sm:px-5">{children}</div> : null}
    </div>
  );
}

export function MoneyClient({
  initialProfile,
  allocation,
  customAllocation,
  transactions,
  monthKey,
  initialTab,
}: {
  initialProfile: FinancialProfile;
  allocation: BudgetAllocationView;
  customAllocation: WeightMap | null;
  transactions: TransactionRecord[];
  monthKey: string;
  initialTab: Tab;
}) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(initialTab);

  // ── Plan state ────────────────────────────────────────────────────────────
  const [profile, setProfile] = useState<FinancialProfile>(initialProfile);
  const [savingPlan, setSavingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planDirty, setPlanDirty] = useState(false);
  const initialProfileRef = useRef(initialProfile);

  useEffect(() => {
    if (initialProfileRef.current !== initialProfile) {
      initialProfileRef.current = initialProfile;
      setProfile(initialProfile);
      setPlanDirty(false);
    }
  }, [initialProfile]);

  const updateProfile = (patch: Partial<FinancialProfile>) => {
    setPlanDirty(true);
    setPlanError(null);
    setProfile((current) => ({
      ...current,
      ...patch,
      ...(patch.commute ? { commute: { ...current.commute, ...patch.commute } } : null),
    }));
  };

  const preview = useMemo(() => calculateFinancials(profile, []), [profile]);
  const previewAllocation = useMemo(
    () =>
      getAllocationForUser({
        profile,
        summary: preview,
        customWeights: customAllocation,
        spentByCategory: {},
      }).allocation,
    [profile, preview, customAllocation],
  );

  async function savePlan() {
    if (savingPlan) return;
    if (profile.monthlyTakeHome + profile.additionalIncome <= 0) {
      setPlanError("Add your monthly take-home pay (or reliable additional income) before saving.");
      return;
    }
    if (profile.savingsMode === "percent" && profile.savingsValue > 100) {
      setPlanError("Your savings percentage can't be more than 100% of income.");
      return;
    }
    setSavingPlan(true);
    setPlanError(null);
    const result = await api("/api/profile", { method: "PUT", body: { profile, complete: true } });
    setSavingPlan(false);
    if (!result.ok) {
      setPlanError(result.error);
      toast.push({ title: "Couldn't save your plan", description: result.error, tone: "error" });
      return;
    }
    setPlanDirty(false);
    toast.push({ title: "Plan saved", description: "Dashboard, budgets and shopping limits now use these numbers.", tone: "success" });
    router.refresh();
  }

  // ── Budget editor state ───────────────────────────────────────────────────
  const [amounts, setAmounts] = useState<Record<BudgetCategoryKey, number>>(() => {
    const next = {} as Record<BudgetCategoryKey, number>;
    for (const category of allocation.categories) next[category.key] = category.allocated;
    return next;
  });
  const [savingBudgets, setSavingBudgets] = useState(false);
  const [resettingBudgets, setResettingBudgets] = useState(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const allocationRef = useRef(allocation);

  useEffect(() => {
    if (allocationRef.current !== allocation) {
      allocationRef.current = allocation;
      const next = {} as Record<BudgetCategoryKey, number>;
      for (const category of allocation.categories) next[category.key] = category.allocated;
      setAmounts(next);
    }
  }, [allocation]);

  const pool = allocation.pool;
  const amountTotal = BUDGET_CATEGORIES.reduce((total, category) => total + Math.max(0, Math.round(amounts[category.key] ?? 0)), 0);
  const overAllocated = amountTotal > pool;
  const leftover = pool - amountTotal;

  async function saveBudgets() {
    if (savingBudgets || overAllocated || amountTotal <= 0) return;
    const converted = weightsFromAmounts(amounts, pool);
    if (!converted) {
      setBudgetError("Allocate at least ₹1 and keep the total within your flexible pool.");
      return;
    }
    setSavingBudgets(true);
    setBudgetError(null);
    const result = await api("/api/allocation", { method: "PUT", body: { weights: converted.weights } });
    setSavingBudgets(false);
    if (!result.ok) {
      setBudgetError(result.error);
      toast.push({ title: "Couldn't save budgets", description: result.error, tone: "error" });
      return;
    }
    toast.push({
      title: "Category budgets saved",
      description: leftover > 0 ? `${formatINR(leftover)} stays unallocated for now.` : "Every rupee of your flexible pool is allocated.",
      tone: "success",
    });
    router.refresh();
  }

  async function resetBudgets() {
    if (resettingBudgets) return;
    setResettingBudgets(true);
    setBudgetError(null);
    const result = await api("/api/allocation", { method: "DELETE" });
    setResettingBudgets(false);
    if (!result.ok) {
      setBudgetError(result.error);
      return;
    }
    toast.push({ title: "Back to the suggested split", description: "ORBIT rebuilt your category budgets from your plan.", tone: "info" });
    router.refresh();
  }

  function distributeEvenly() {
    setBudgetError(null);
    const each = Math.floor(pool / BUDGET_CATEGORIES.length);
    const next = {} as Record<BudgetCategoryKey, number>;
    BUDGET_CATEGORIES.forEach((category) => {
      next[category.key] = each;
    });
    setAmounts(next);
  }

  function fillFromSuggested() {
    setBudgetError(null);
    const next = {} as Record<BudgetCategoryKey, number>;
    for (const category of previewAllocation.categories) next[category.key] = category.allocated;
    setAmounts(next);
  }

  // ── Spend state ───────────────────────────────────────────────────────────
  const [spendCategory, setSpendCategory] = useState<BudgetCategoryKey>("dining");
  const [spendDescription, setSpendDescription] = useState("");
  const [spendAmount, setSpendAmount] = useState(0);
  const [spendDate, setSpendDate] = useState(() => toDateKey());
  const [logging, setLogging] = useState(false);
  const [spendError, setSpendError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function logSpend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (logging) return;
    if (spendDescription.trim().length < 2) return setSpendError("Add a short description for this expense.");
    if (spendAmount <= 0) return setSpendError("Enter an amount above zero.");
    setLogging(true);
    setSpendError(null);
    const result = await api("/api/transactions", {
      method: "POST",
      body: { category: spendCategory, description: spendDescription.trim(), amount: spendAmount, occurredOn: spendDate || undefined },
    });
    setLogging(false);
    if (!result.ok) {
      setSpendError(result.error);
      return;
    }
    setSpendDescription("");
    setSpendAmount(0);
    toast.push({ title: "Spending logged", description: `${formatINR(spendAmount)} added to your ${BUDGET_CATEGORIES.find((c) => c.key === spendCategory)?.label} budget.`, tone: "success" });
    router.refresh();
  }

  async function deleteTxn(id: string, description: string) {
    if (deletingId) return;
    setDeletingId(id);
    const result = await api(`/api/transactions/${id}`, { method: "DELETE" });
    setDeletingId(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't delete entry", description: result.error, tone: "error" });
      return;
    }
    toast.push({ title: "Entry removed", description: `${description} is no longer counted in this month's spending.`, tone: "info" });
    router.refresh();
  }

  const monthTransactions = transactions;
  const categoryLabel = (key: string) => BUDGET_CATEGORIES.find((category) => category.key === key)?.label ?? key.replace(/_/g, " ");
  const spendRemaining = allocation.categories.find((category) => category.key === spendCategory)?.remaining ?? 0;
  const spendOver = spendAmount > 0 && spendAmount > spendRemaining;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented options={TABS} value={tab} onChange={setTab} ariaLabel="My Money sections" />
        <span className="hidden items-center gap-1.5 text-xs text-dim sm:inline-flex">
          <CalendarDays className="size-3.5" /> Showing {monthLabel(monthKey)}
        </span>
      </div>

      {/* ── TAB: PLAN ─────────────────────────────────────────────────────── */}
      {tab === "plan" ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <PlanSection title="Income" hint="Take-home pay, other reliable income and variable pay" defaultOpen>
              <IncomeFields value={profile} onChange={updateProfile} />
            </PlanSection>
            <PlanSection title="Home & bills" hint={`${formatINR(preview.essentials.housing)} counted in essentials`}>
              <HousingFields value={profile} onChange={updateProfile} />
            </PlanSection>
            <PlanSection title="Food" hint={`Groceries & essential food ${formatINR(preview.essentials.food)}`}>
              <FoodFields value={profile} onChange={updateProfile} />
            </PlanSection>
            <PlanSection title="Commute" hint={`${formatINR(preview.essentials.commute)} in your plan right now`}>
              <CommuteFields value={profile} onChange={updateProfile} />
            </PlanSection>
            <PlanSection title="EMIs, cards & protection" hint={`${formatINR(preview.debt.total)} EMIs + ${formatINR(profile.insurance + profile.otherEssential)} protection/other`}>
              <DebtFields value={profile} onChange={updateProfile} />
            </PlanSection>
            <PlanSection title="Lifestyle shape" hint="Typical monthly spending — used only to shape your category split">
              <LifestyleFields value={profile} onChange={updateProfile} />
            </PlanSection>
            <PlanSection title="Savings, safety & what you hold" hint={`Target ${formatINR(preview.savings.targetFromInput)} · buffer ${formatINR(profile.safetyBuffer)}`}>
              <SavingsFields value={profile} onChange={updateProfile} />
            </PlanSection>
            <PlanSection title="Preferences" hint="Saver / balanced / lifestyle and risk comfort">
              <PreferenceFields value={profile} onChange={updateProfile} />
            </PlanSection>
          </div>

          {/* Sticky live summary + save */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <Card className="p-5">
              <p className="text-[0.68rem] font-semibold tracking-[0.18em] text-brand uppercase">
                {planDirty ? "Unsaved changes · preview" : "Saved plan"}
              </p>
              <p className="font-display num mt-2 text-3xl font-semibold text-ink">{formatINR(preview.availableToSpend)}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">safe to spend this month</p>

              {preview.isOvercommitted ? (
                <InlineNote tone="negative" className="mt-3" icon={CircleAlert}>
                  Commitments exceed income by {formatINR(preview.shortfall)}. Save anyway to see it flagged across ORBIT, or
                  trim something first.
                </InlineNote>
              ) : null}

              <dl className="mt-4 space-y-2 border-t border-line pt-4 text-xs">
                <SummaryRow label="Reliable income" value={formatINR(preview.income.reliable)} />
                <SummaryRow label="Essentials" value={`− ${formatINR(preview.essentials.total)}`} muted />
                <SummaryRow label="EMIs & debt" value={`− ${formatINR(preview.debt.total)}`} muted />
                <SummaryRow label="Planned savings" value={`− ${formatINR(preview.savings.plannedSavings)}`} muted />
                <SummaryRow label="Safety buffer" value={`− ${formatINR(preview.safetyBuffer)}`} muted />
              </dl>

              <div className="mt-4 rounded-xl border border-line bg-white/[0.02] px-3.5 py-3 text-xs leading-relaxed text-muted">
                <span className="font-semibold text-ink">Saved allocation uses a {formatINR(allocation.pool)} pool.</span>{" "}
                {planDirty ? (
                  <>Saving a new plan recalculates your category budgets from {formatINR(preview.availableToSpend)}.</>
                ) : (
                  <>That already matches your saved plan.</>
                )}
              </div>

              {planError ? (
                <p role="alert" className="mt-3 text-xs leading-relaxed text-coral">
                  {planError}
                </p>
              ) : null}

              <Button className="mt-4 w-full" onClick={savePlan} loading={savingPlan} disabled={!planDirty || savingPlan}>
                {!savingPlan ? <Save className="size-4" /> : null}
                {planDirty ? "Save plan" : "Plan saved"}
              </Button>
              {!planDirty ? (
                <p className="mt-2 text-center text-[0.7rem] text-dim">Edit any field to enable saving.</p>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setProfile(initialProfile);
                    setPlanDirty(false);
                    setPlanError(null);
                  }}
                  className="mt-2 w-full text-center text-[0.7rem] text-dim underline-offset-2 hover:text-ink hover:underline"
                >
                  Discard changes
                </button>
              )}
            </Card>
            <InlineNote tone="info" className="mt-3" icon={ShieldCheck}>
              Changing your income or expenses updates safe-to-spend, category budgets, shopping limits and the assistant
              everywhere.
            </InlineNote>
          </aside>
        </div>
      ) : null}

      {/* ── TAB: BUDGETS ──────────────────────────────────────────────────── */}
      {tab === "budgets" ? (
        <div className="space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">Split your {formatINR(pool)} flexible pool</h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                  Edit what each category gets this month. Savings, EMIs, essentials and your buffer are already protected —
                  this pool is the only money you can move around.
                </p>
              </div>
              <Badge tone={allocation.source === "custom" ? "violet" : "cyan"}>
                {allocation.source === "custom" ? "Custom allocation" : "Suggested allocation"}
              </Badge>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {BUDGET_CATEGORIES.map((category) => {
                const spent = allocation.categories.find((item) => item.key === category.key)?.spent ?? 0;
                const value = amounts[category.key] ?? 0;
                const belowSpent = value < spent;
                return (
                  <div key={category.key} className="rounded-2xl border border-line bg-white/[0.015] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: category.color }} />
                        <span className="truncate text-sm font-semibold text-ink">{category.label}</span>
                      </span>
                      <span className="num shrink-0 text-[0.68rem] text-dim">spent {formatINR(spent)}</span>
                    </div>
                    <label className="mt-2.5 block">
                      <span className="sr-only">{category.label} budget</span>
                      <RupeeInput
                        value={value}
                        onChange={(next) => {
                          setBudgetError(null);
                          setAmounts((current) => ({ ...current, [category.key]: next }));
                        }}
                        ariaLabel={`${category.label} monthly budget`}
                      />
                    </label>
                    <div className="mt-2 flex items-center justify-between text-[0.68rem]">
                      <span className="text-dim">{category.description}</span>
                      <span className={cn("num shrink-0 font-medium", belowSpent ? "text-amber" : "text-mint")}>
                        {belowSpent ? `${formatINR(spent - value)} short of spent` : `${formatINR(value - spent)} left`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">
                    Allocated {formatINR(amountTotal)} <span className="font-normal text-muted">of {formatINR(pool)}</span>
                  </span>
                  <span className={cn("num text-sm font-semibold", overAllocated ? "text-coral" : leftover === 0 ? "text-mint" : "text-amber")}>
                    {overAllocated ? `${formatINR(-leftover)} over the pool` : leftover === 0 ? "Fully allocated" : `${formatINR(leftover)} unallocated`}
                  </span>
                </div>
                <Progress
                  value={pool > 0 ? Math.min(100, (amountTotal / pool) * 100) : 0}
                  className="mt-2.5"
                  color={overAllocated ? "#FF7878" : "#67E8F9"}
                  label="Pool allocated"
                />
                {budgetError ? (
                  <p role="alert" className="mt-2 text-xs text-coral">
                    {budgetError}
                  </p>
                ) : overAllocated ? (
                  <p className="mt-2 text-xs text-coral">
                    You&apos;ve allocated {formatINR(-leftover)} more than your pool. Lower a category or raise your pool by
                    changing your plan.
                  </p>
                ) : (
                  <p className="mt-2 text-xs leading-relaxed text-dim">
                    Unallocated money still stays in your safe-to-spend pool; it just isn&apos;t assigned to a category yet.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="sm" onClick={fillFromSuggested} disabled={pool <= 0}>
                  Use suggested split
                </Button>
                <Button variant="ghost" size="sm" onClick={distributeEvenly} disabled={pool <= 0}>
                  Split evenly
                </Button>
                <Button variant="secondary" size="md" onClick={resetBudgets} loading={resettingBudgets} disabled={allocation.source !== "custom" || savingBudgets}>
                  {!resettingBudgets ? <RotateCcw className="size-4" /> : null}
                  Reset to suggested
                </Button>
                <Button size="md" onClick={saveBudgets} loading={savingBudgets} disabled={overAllocated || amountTotal <= 0 || savingBudgets}>
                  {!savingBudgets ? <Save className="size-4" /> : null}
                  Save budgets
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {/* ── TAB: SPEND ────────────────────────────────────────────────────── */}
      {tab === "spend" ? (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-ink">Log a lifestyle expense</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Recorded spending reduces the remaining budget of that category and immediately updates what you can afford.
            </p>
            <form onSubmit={logSpend} className="mt-5 space-y-4" noValidate>
              <Field label="Category" htmlFor="spend-category">
                <Select
                  id="spend-category"
                  value={spendCategory}
                  onChange={(event) => setSpendCategory(event.target.value as BudgetCategoryKey)}
                >
                  {BUDGET_CATEGORIES.map((category) => (
                    <option key={category.key} value={category.key}>
                      {category.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {allocation.pool > 0 ? (
                <p className="-mt-2 text-xs text-dim">
                  {formatINR(spendRemaining)} left in {categoryLabel(spendCategory)} this month.
                </p>
              ) : null}
              <Field label="What was it for?" htmlFor="spend-description">
                <Input
                  id="spend-description"
                  value={spendDescription}
                  onChange={(event) => setSpendDescription(event.target.value)}
                  maxLength={90}
                  placeholder="e.g. Dinner with friends"
                  autoComplete="off"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="spend-amount" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
                    Amount
                  </label>
                  <RupeeInput value={spendAmount} onChange={(value) => setSpendAmount(value)} id="spend-amount" ariaLabel="Expense amount" />
                </div>
                <Field label="Date" htmlFor="spend-date">
                  <Input
                    id="spend-date"
                    type="date"
                    value={spendDate}
                    max={toDateKey()}
                    onChange={(event) => setSpendDate(event.target.value)}
                  />
                </Field>
              </div>
              {spendOver ? (
                <InlineNote tone="warning" icon={CircleAlert}>
                  This is {formatINR(spendAmount - spendRemaining)} more than the {formatINR(spendRemaining)} left in{" "}
                  {categoryLabel(spendCategory)}. You can still log it honestly — the category will show as over budget.
                </InlineNote>
              ) : null}
              {spendError ? (
                <p role="alert" className="text-xs text-coral">
                  {spendError}
                </p>
              ) : null}
              <Button type="submit" className="w-full" loading={logging} disabled={logging}>
                {!logging ? <Plus className="size-4" /> : null}
                Add expense
              </Button>
            </form>
            <p className="mt-4 text-[0.7rem] leading-relaxed text-dim">
              Tip: to change your rent, EMIs, savings or income, use the <button type="button" onClick={() => setTab("plan")} className="font-medium text-brand hover:underline">Plan &amp; income</button> tab.
            </p>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">{monthLabel(monthKey)} transactions</h2>
                <p className="mt-0.5 text-xs text-muted">
                  {monthTransactions.length} entries · lifestyle {formatINR(allocation.spentTotal)} of {formatINR(allocation.pool)}
                </p>
              </div>
              <Badge tone="outline">Newest first</Badge>
            </div>

            {monthTransactions.length === 0 ? (
              <EmptyState
                icon={ListPlus}
                className="mt-5"
                title="Nothing logged this month yet"
                body="Add a lifestyle expense on the left and it will appear here and reduce that category's budget."
              />
            ) : (
              <ul className="mt-4 divide-y divide-line">
                {monthTransactions.map((txn) => {
                  const canDelete = txn.source !== "goal" && deletingId !== "busy";
                  const isLifestyle = txn.bucket === "lifestyle";
                  return (
                    <li key={txn.id} className="flex items-center gap-3 py-3">
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl border text-xs font-semibold",
                          isLifestyle
                            ? "border-brand/20 bg-brand/[0.07] text-brand"
                            : txn.bucket === "savings"
                              ? "border-mint/20 bg-mint/[0.06] text-mint"
                              : "border-line bg-white/[0.03] text-muted",
                        )}
                        aria-hidden
                      >
                        {txn.bucket === "savings" ? <PiggyBank className="size-4" /> : isLifestyle ? <Wallet className="size-4" /> : <ShieldCheck className="size-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{txn.description}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.7rem] text-dim">
                          <span>{formatDateShort(txn.occurredOn)}</span>
                          <span>·</span>
                          <span>{categoryLabel(txn.category)}</span>
                          <span>·</span>
                          <span className="capitalize">
                            {txn.source === "purchase"
                              ? "shopping purchase"
                              : txn.source === "statement_import"
                                ? "bank statement"
                                : txn.source === "cash_estimate"
                                  ? "cash estimate"
                                  : txn.bucket}
                          </span>
                        </p>
                      </div>
                      <span className="num shrink-0 text-sm font-semibold text-ink">{formatINR(txn.amount)}</span>
                      {canDelete ? (
                        <button
                          type="button"
                          onClick={() => void deleteTxn(txn.id, txn.description)}
                          disabled={deletingId === txn.id}
                          aria-label={`Delete ${txn.description}`}
                          title="Delete entry"
                          className="rounded-lg p-2 text-dim transition-colors hover:bg-coral/10 hover:text-coral disabled:opacity-40"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      ) : txn.source === "goal" ? (
                        <span className="w-8 shrink-0 text-center text-[0.62rem] text-dim" title="Goal contributions are managed from Goals & Savings">
                          goal
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-xs text-muted">Want to plan rather than log? Turn a wishlist item into a savings goal.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setTab("statement")} className={buttonClasses("ghost", "sm")}>
                  Upload statement <ArrowRight className="size-3.5" />
                </button>
                <button type="button" onClick={() => setTab("budgets")} className={buttonClasses("ghost", "sm")}>
                  Adjust budgets <ArrowRight className="size-3.5" />
                </button>
                <button type="button" onClick={() => setTab("plan")} className={buttonClasses("ghost", "sm")}>
                  Edit plan <ArrowRight className="size-3.5" />
                </button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {/* ── TAB: STATEMENT & CASH ─────────────────────────────────────────── */}
      {tab === "statement" ? <StatementImporter onImported={() => setTab("spend")} /> : null}
    </div>
  );
}

function SummaryRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={cn("num font-semibold", muted ? "text-muted" : "text-ink")}>{value}</dd>
    </div>
  );
}

export type { Tab };
