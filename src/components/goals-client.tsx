"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Calculator,
  CheckCircle2,
  CircleAlert,
  Flag,
  PiggyBank,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  EmptyState,
  Field,
  InlineNote,
  Input,
  Modal,
  Progress,
  RupeeInput,
  SectionTitle,
  Segmented,
  Select,
  Stat,
  type BadgeTone,
} from "@/components/ui";
import { useToast } from "@/components/toast";
import { api } from "@/lib/client/api";
import { analyzeGoal, type EmergencyFundPlan, type GoalPlan, type GoalStatus } from "@/lib/engine/goals";
import type { FinancialProfile, Goal } from "@/lib/engine/types";
import { addMonths, cn, formatDateShort, formatINR, formatPercent, monthLabel, parseDateKey, toDateKey } from "@/lib/format";

const STATUS_TONE: Record<GoalStatus, BadgeTone> = {
  achieved: "mint",
  on_track: "cyan",
  behind: "amber",
  needs_plan: "neutral",
};

const STATUS_BAR: Record<GoalStatus, string> = {
  achieved: "#39D5B5",
  on_track: "#67E8F9",
  behind: "#F5B942",
  needs_plan: "#8B7CFF",
};

const GOAL_CATEGORIES = [
  { value: "travel", label: "Travel" },
  { value: "electronics", label: "Electronics" },
  { value: "home", label: "Home" },
  { value: "education", label: "Education" },
  { value: "vehicle", label: "Vehicle" },
  { value: "gadget", label: "Gadget" },
  { value: "other", label: "Other" },
] as const;

const MONTH_OPTIONS = [
  { value: "3" as const, label: "3 months" },
  { value: "6" as const, label: "6 months" },
  { value: "12" as const, label: "12 months" },
];

export interface GoalsPlanSummary {
  reliableIncome: number;
  essentials: number;
  debt: number;
  plannedSavings: number;
  safetyBuffer: number;
  availableToSpend: number;
  flexiblePool: number;
  savingsRatePct: number;
}

export function GoalsClient({
  profile,
  emergency,
  goalPlans,
  planSummary,
  monthKey,
}: {
  profile: FinancialProfile;
  emergency: EmergencyFundPlan;
  goalPlans: GoalPlan[];
  planSummary: GoalsPlanSummary;
  monthKey: string;
}) {
  const router = useRouter();
  const toast = useToast();

  const [savingMonths, setSavingMonths] = useState(false);
  const [goalModal, setGoalModal] = useState<{ mode: "create" } | { mode: "edit"; goal: GoalPlan } | null>(null);
  const [contributeGoal, setContributeGoal] = useState<GoalPlan | null>(null);
  const [deleteGoal, setDeleteGoal] = useState<GoalPlan | null>(null);

  const totalTarget = goalPlans.reduce((total, goal) => total + goal.targetAmount, 0);
  const totalSaved = goalPlans.reduce((total, goal) => total + Math.min(goal.currentAmount, goal.targetAmount), 0);
  const activeGoals = goalPlans.filter((goal) => goal.status !== "achieved");
  const totalMonthly = activeGoals.reduce((total, goal) => total + goal.monthlyContribution, 0);
  const achievedCount = goalPlans.length - activeGoals.length;

  async function changeEmergencyMonths(value: "3" | "6" | "12") {
    if (savingMonths || profile.emergencyTargetMonths === Number(value)) return;
    setSavingMonths(true);
    const result = await api("/api/profile", {
      method: "PUT",
      body: { profile: { ...profile, emergencyTargetMonths: Number(value) }, complete: true },
    });
    setSavingMonths(false);
    if (!result.ok) {
      toast.push({ title: "Couldn't update emergency target", description: result.error, tone: "error" });
      return;
    }
    toast.push({
      title: `Emergency target set to ${value} months`,
      description: `Your protected cushion now targets ${value} × ${formatINR(emergency.essentialMonthly)} essential spending.`,
      tone: "success",
    });
    router.refresh();
  }

  const emergencyProgress = Math.min(100, emergency.progressPct);

  return (
    <div className="space-y-7">
      {/* Top stats */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Planned savings / month"
          value={formatINR(planSummary.plannedSavings)}
          sub={`${formatPercent(planSummary.savingsRatePct, { decimals: 1 })} of ${formatINR(planSummary.reliableIncome)} reliable income`}
          tone="positive"
          icon={PiggyBank}
        />
        <Stat
          label="Protection before spending"
          value={formatINR(planSummary.essentials + planSummary.debt + planSummary.plannedSavings + planSummary.safetyBuffer)}
          sub={`Essentials, EMIs, savings and buffer come out first`}
          icon={ShieldCheck}
        />
        <Stat
          label="Goals funded"
          value={`${formatINR(totalSaved)} / ${formatINR(totalTarget)}`}
          sub={`${goalPlans.length} goal${goalPlans.length === 1 ? "" : "s"}${achievedCount > 0 ? ` · ${achievedCount} reached` : ""}`}
          tone="brand"
          icon={Target}
        />
        <Stat
          label="Safe to spend"
          value={formatINR(planSummary.availableToSpend)}
          sub={`Flexible pool split across categories in My Money`}
          icon={Wallet}
        />
      </div>

      {/* Emergency fund */}
      <Card className="p-5 sm:p-6">
        <SectionTitle
          title="Emergency fund"
          subtitle="A protected cushion for essentials only. ORBIT never counts this money as spendable or lets shopping dip into it."
          icon={ShieldCheck}
          action={
            <div className="w-full sm:w-auto">
              <Segmented
                options={MONTH_OPTIONS}
                value={String(profile.emergencyTargetMonths) as "3" | "6" | "12"}
                onChange={(value) => void changeEmergencyMonths(value)}
                size="sm"
                ariaLabel="Emergency fund target months"
              />
            </div>
          }
        />
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs text-muted">Protected so far</p>
                <p className="font-display num mt-1 text-4xl font-semibold text-ink">{formatINR(emergency.current)}</p>
                <p className="num mt-1 text-sm text-muted">
                  of {formatINR(emergency.target)}{" "}
                  <span className="text-dim">
                    ({emergency.targetMonths} months × {formatINR(emergency.essentialMonthly)} essentials)
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="num font-display text-2xl font-semibold text-mint">{Math.round(emergencyProgress)}%</p>
                <p className="text-xs text-dim">funded</p>
              </div>
            </div>
            <Progress value={emergencyProgress} className="mt-4 h-2.5" color="#39D5B5" label="Emergency fund progress" />
            <div className="mt-4 grid gap-2 text-xs text-muted sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-white/[0.02] px-3 py-2.5">
                <span className="block text-dim">Still to build</span>
                <span className="num mt-0.5 block text-sm font-semibold text-ink">
                  {emergency.gap === 0 ? "Fully funded" : formatINR(emergency.gap)}
                </span>
              </div>
              <div className="rounded-xl border border-line bg-white/[0.02] px-3 py-2.5">
                <span className="block text-dim">Monthly contribution</span>
                <span className="num mt-0.5 block text-sm font-semibold text-ink">
                  {emergency.monthlyContribution > 0 ? formatINR(emergency.monthlyContribution) : "Not set"}
                </span>
              </div>
              <div className="rounded-xl border border-line bg-white/[0.02] px-3 py-2.5">
                <span className="block text-dim">Projected finish</span>
                <span className="num mt-0.5 block text-sm font-semibold text-ink">
                  {emergency.gap === 0
                    ? "Done"
                    : emergency.completionDate
                      ? formatDateShort(emergency.completionDate)
                      : "Add a contribution"}
                </span>
              </div>
            </div>
            <p className="mt-3 text-[0.72rem] leading-relaxed text-dim">
              {emergency.gap === 0
                ? "Your cushion covers the essentials target you chose. It stays protected — ORBIT won't add it to your shopping budgets."
                : emergency.monthlyContribution > 0 && emergency.monthsToTarget !== null
                  ? `At ${formatINR(emergency.monthlyContribution)} a month, the remaining ${formatINR(emergency.gap)} takes about ${emergency.monthsToTarget} month${emergency.monthsToTarget === 1 ? "" : "s"} to cover.`
                  : "Add a monthly emergency-fund contribution in My Money → Plan to get a projected finish date."}
            </p>
          </div>

          <div className="rounded-2xl border border-mint/20 bg-mint/[0.035] p-4 sm:p-5">
            <p className="text-[0.68rem] font-semibold tracking-[0.16em] text-mint uppercase">Why this stays separate</p>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-mint" />
                Safe-to-spend is calculated after essentials, EMIs, planned savings and your safety buffer — the emergency fund
                is never part of your flexible pool.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-mint" />
                A purchase only fits if the product&apos;s total cost is within that category&apos;s remaining budget this month.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-mint" />
                If a goal or cushion looks short, ORBIT suggests trimming planned lifestyle spending — not borrowing or dipping
                into protected money.
              </li>
            </ul>
            <InlineNote tone="neutral" className="mt-4 text-[0.68rem]">
              ORBIT gives general planning information, not investment, tax or insurance advice. It doesn&apos;t recommend
              specific financial products.
            </InlineNote>
          </div>
        </div>
      </Card>

      {/* Goals list */}
      <section>
        <SectionTitle
          title="Your savings goals"
          subtitle="Track what you're setting aside, what it takes each month, and whether the date still works. Contributions are logged as savings, not spending."
          icon={Flag}
          action={
            <Button onClick={() => setGoalModal({ mode: "create" })}>
              <Plus className="size-4" /> Add goal
            </Button>
          }
        />
        {goalPlans.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No savings goals yet"
            body="Add a goal with a target amount and (optionally) a date and monthly contribution. ORBIT works out whether the plan reaches it and what to set aside."
            action={
              <Button onClick={() => setGoalModal({ mode: "create" })}>
                <Plus className="size-4" /> Create your first goal
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {goalPlans.map((goal) => {
              const tone = STATUS_TONE[goal.status];
              const targetDatePassed = goal.deadlinePassed;
              return (
                <Card key={goal.id} className="flex flex-col p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display truncate text-lg font-semibold text-ink">{goal.name}</h3>
                        {goal.priority !== "low" ? (
                          <Badge tone={goal.priority === "high" ? "violet" : "outline"}>{goal.priority} priority</Badge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[0.68rem] tracking-wide text-dim uppercase">
                        {goal.category.replace(/_/g, " ")}
                        {goal.targetDate ? ` · target date ${formatDateShort(goal.targetDate)}` : " · no deadline"}
                      </p>
                    </div>
                    <Badge tone={tone}>{goal.statusLabel}</Badge>
                  </div>

                  <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
                    <p className="num text-sm text-muted">
                      <span className="font-display text-2xl font-semibold text-ink">{formatINR(goal.currentAmount)}</span> of{" "}
                      {formatINR(goal.targetAmount)}
                    </p>
                    <span className="num text-sm font-semibold" style={{ color: STATUS_BAR[goal.status] }}>
                      {formatPercent(goal.progressPct, { decimals: 0 })}
                    </span>
                  </div>
                  <Progress value={goal.progressPct} className="mt-2" color={STATUS_BAR[goal.status]} label={`${goal.name} progress`} />

                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line pt-4 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-dim">Still needed</dt>
                      <dd className="num mt-0.5 font-semibold text-ink">{formatINR(goal.remaining)}</dd>
                    </div>
                    <div>
                      <dt className="text-dim">Monthly set aside</dt>
                      <dd className="num mt-0.5 font-semibold text-ink">
                        {goal.monthlyContribution > 0 ? formatINR(goal.monthlyContribution) : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-dim">{goal.targetDate ? "Required / month" : "Projected finish"}</dt>
                      <dd
                        className={cn(
                          "num mt-0.5 font-semibold",
                          goal.contributionGap > 0 ? "text-amber" : goal.projectedDate ? "text-ink" : "text-dim",
                        )}
                      >
                        {goal.status === "achieved"
                          ? "Complete"
                          : goal.requiredMonthly !== null && goal.targetDate
                            ? formatINR(goal.requiredMonthly)
                            : goal.projectedDate
                              ? formatDateShort(goal.projectedDate)
                              : "No plan yet"}
                      </dd>
                    </div>
                    {goal.contributionGap > 0 && goal.targetDate && !targetDatePassed ? (
                      <div>
                        <dt className="text-dim">Monthly gap</dt>
                        <dd className="num mt-0.5 font-semibold text-amber">{formatINR(goal.contributionGap)} short</dd>
                      </div>
                    ) : null}
                    {goal.projectedDate && goal.targetDate && goal.status !== "achieved" ? (
                      <div>
                        <dt className="text-dim">At current pace</dt>
                        <dd className="num mt-0.5 font-semibold text-ink">
                          {goal.monthsToFinish !== null ? `${goal.monthsToFinish} month${goal.monthsToFinish === 1 ? "" : "s"}` : "—"}
                          {goal.monthsToFinish !== null ? ` (${formatDateShort(goal.projectedDate)})` : ""}
                        </dd>
                      </div>
                    ) : null}
                    {goal.monthsLeft !== null && goal.status !== "achieved" && !targetDatePassed ? (
                      <div>
                        <dt className="text-dim">Months to deadline</dt>
                        <dd className="num mt-0.5 font-semibold text-ink">{Math.max(1, goal.monthsLeft)}</dd>
                      </div>
                    ) : null}
                  </dl>

                  <p
                    className={cn(
                      "mt-3.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed",
                      goal.status === "achieved"
                        ? "border-mint/20 bg-mint/[0.05] text-mint/90"
                        : goal.status === "behind"
                          ? "border-amber/20 bg-amber/[0.055] text-amber/90"
                          : "border-line bg-white/[0.02] text-muted",
                    )}
                  >
                    {goal.note}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    <Button size="sm" onClick={() => setContributeGoal(goal)} disabled={goal.status === "achieved"}>
                      <PiggyBank className="size-3.5" /> Contribute
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setGoalModal({ mode: "edit", goal })}>
                      Edit plan
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto text-coral hover:bg-coral/10 hover:text-coral"
                      onClick={() => setDeleteGoal(goal)}
                      aria-label={`Delete goal ${goal.name}`}
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
        {activeGoals.length > 0 ? (
          <p className="mt-3 text-xs text-muted">
            Active goals ask for <span className="num font-semibold text-ink">{formatINR(totalMonthly)}</span> a month in total.
            Your plan currently reserves <span className="num font-semibold text-ink">{formatINR(planSummary.plannedSavings)}</span>{" "}
            for savings each month — compare the two in My Money if they differ.
          </p>
        ) : null}
      </section>

      {/* Simulator */}
      <SavingsSimulator />

      {/* Modals */}
      {goalModal ? (
        <GoalFormModal
          key={goalModal.mode === "edit" ? goalModal.goal.id : "create"}
          mode={goalModal.mode}
          goal={goalModal.mode === "edit" ? goalModal.goal : undefined}
          onClose={() => setGoalModal(null)}
        />
      ) : null}

      {contributeGoal ? (
        <ContributeModal
          goal={contributeGoal}
          onClose={() => setContributeGoal(null)}
          onDone={() => {
            setContributeGoal(null);
            router.refresh();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(deleteGoal)}
        onClose={() => setDeleteGoal(null)}
        title="Delete this goal?"
        description={
          deleteGoal
            ? `"${deleteGoal.name}" and its saved progress will be removed. Past savings contributions already logged in your transactions stay recorded, but this goal will no longer be tracked.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteGoal(null)}>
              Keep goal
            </Button>
            <DeleteGoalButton goal={deleteGoal} onDeleted={() => setDeleteGoal(null)} />
          </>
        }
      >
        {deleteGoal ? (
          <p className="text-xs leading-relaxed text-muted">
            {formatINR(deleteGoal.currentAmount)} is currently recorded toward this {formatINR(deleteGoal.targetAmount)} goal.
          </p>
        ) : null}
      </Modal>

      <p className="text-center text-[0.68rem] leading-relaxed text-dim">
        Showing plan for {monthLabel(monthKey)} · ORBIT is a planning tool, not a bank or registered investment adviser.
      </p>
    </div>
  );
}

function DeleteGoalButton({ goal, onDeleted }: { goal: GoalPlan | null; onDeleted: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function handle() {
    if (!goal || busy) return;
    setBusy(true);
    const result = await api(`/api/goals/${goal.id}`, { method: "DELETE" });
    setBusy(false);
    if (!result.ok) {
      toast.push({ title: "Couldn't delete goal", description: result.error, tone: "error" });
      return;
    }
    toast.push({ title: "Goal deleted", description: `"${goal.name}" was removed from your goals.`, tone: "info" });
    onDeleted();
    router.refresh();
  }

  return (
    <Button variant="danger" onClick={() => void handle()} loading={busy}>
      {!busy ? <Trash2 className="size-4" /> : null}
      Delete goal
    </Button>
  );
}

interface GoalFormValues {
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  monthlyContribution: number;
  priority: "high" | "medium" | "low";
  category: string;
}

function GoalFormModal({
  mode,
  goal,
  onClose,
}: {
  mode: "create" | "edit";
  goal?: GoalPlan;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<GoalFormValues>({
    name: goal?.name ?? "",
    targetAmount: goal?.targetAmount ?? 0,
    currentAmount: goal?.currentAmount ?? 0,
    targetDate: goal?.targetDate ?? "",
    monthlyContribution: goal?.monthlyContribution ?? 0,
    priority: goal?.priority ?? "medium",
    category: goal?.category ?? "other",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const preview = useMemo(() => {
    if (values.targetAmount <= 0) return null;
    const candidate: Goal = {
      id: goal?.id ?? "preview",
      name: values.name.trim() || "This goal",
      targetAmount: values.targetAmount,
      currentAmount: Math.min(values.currentAmount, values.targetAmount),
      targetDate: values.targetDate || null,
      monthlyContribution: values.monthlyContribution,
      priority: values.priority,
      category: values.category,
    };
    return analyzeGoal(candidate);
  }, [values, goal]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const name = values.name.trim();
    if (name.length < 2) return setError("Give the goal a name (at least 2 characters).");
    if (values.targetAmount <= 0) return setError("Enter a target amount above zero.");
    if (values.currentAmount > values.targetAmount) return setError("Amount already saved can't be more than the target.");
    if (values.monthlyContribution > values.targetAmount) return setError("Monthly contribution can't exceed the whole target.");
    setSaving(true);
    setError(null);
    const body = {
      name,
      targetAmount: values.targetAmount,
      currentAmount: values.currentAmount,
      targetDate: values.targetDate || null,
      monthlyContribution: values.monthlyContribution,
      priority: values.priority,
      category: values.category,
    };
    const result =
      mode === "create"
        ? await api("/api/goals", { method: "POST", body })
        : await api(`/api/goals/${goal!.id}`, { method: "PATCH", body });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.push({
      title: mode === "create" ? "Goal added" : "Goal updated",
      description:
        preview?.requiredMonthly !== null && preview?.targetDate
          ? `${name} needs about ${formatINR(preview.requiredMonthly)} a month to hit ${formatDateShort(preview.targetDate)}.`
          : `${name} is now tracked in your goals.`,
      tone: "success",
    });
    onClose();
    router.refresh();
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={mode === "create" ? "Add a savings goal" : "Edit goal plan"}
      description="Contributions you log are recorded as savings transactions for the current month."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="goal-form" loading={saving}>
            {!saving ? <CheckCircle2 className="size-4" /> : null}
            {mode === "create" ? "Add goal" : "Save changes"}
          </Button>
        </>
      }
    >
      <form id="goal-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="What are you saving for?" htmlFor="goal-name">
          <Input
            id="goal-name"
            value={values.name}
            onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
            maxLength={80}
            placeholder="e.g. Japan trip, new laptop"
            autoFocus
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="goal-target" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
              Target amount
            </label>
            <RupeeInput
              id="goal-target"
              value={values.targetAmount}
              onChange={(value) => setValues((current) => ({ ...current, targetAmount: value }))}
              ariaLabel="Goal target amount"
            />
          </div>
          <div>
            <label htmlFor="goal-current" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
              Already saved
            </label>
            <RupeeInput
              id="goal-current"
              value={values.currentAmount}
              onChange={(value) => setValues((current) => ({ ...current, currentAmount: value }))}
              ariaLabel="Amount already saved"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="goal-monthly" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
              Monthly set-aside
            </label>
            <RupeeInput
              id="goal-monthly"
              value={values.monthlyContribution}
              onChange={(value) => setValues((current) => ({ ...current, monthlyContribution: value }))}
              ariaLabel="Monthly contribution"
            />
          </div>
          <Field label="Target date" htmlFor="goal-date" optional>
            <Input
              id="goal-date"
              type="date"
              value={values.targetDate}
              onChange={(event) => setValues((current) => ({ ...current, targetDate: event.target.value }))}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority" htmlFor="goal-priority">
            <Select
              id="goal-priority"
              value={values.priority}
              onChange={(event) => setValues((current) => ({ ...current, priority: event.target.value as GoalFormValues["priority"] }))}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </Field>
          <Field label="Category" htmlFor="goal-category">
            <Select
              id="goal-category"
              value={values.category}
              onChange={(event) => setValues((current) => ({ ...current, category: event.target.value }))}
            >
              {GOAL_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {preview && values.targetAmount > 0 ? (
          <div className="rounded-2xl border border-line bg-white/[0.02] p-3.5 text-xs leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <Sparkles className="size-3.5 text-brand" /> Plan preview
            </p>
            <p className="mt-1.5">{preview.note}</p>
            <p className="mt-1 text-dim">
              {preview.statusLabel} · {formatPercent(preview.progressPct, { decimals: 0 })} funded
              {preview.targetDate && preview.requiredMonthly !== null && preview.status !== "achieved"
                ? ` · ${formatINR(preview.requiredMonthly)}/month needed to hit the date`
                : ""}
            </p>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="flex items-start gap-2 text-xs leading-relaxed text-coral">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" /> {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

function ContributeModal({
  goal,
  onClose,
  onDone,
}: {
  goal: GoalPlan;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [amount, setAmount] = useState(goal.monthlyContribution > 0 ? Math.min(goal.monthlyContribution, goal.remaining) : Math.min(1000, goal.remaining));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const contribution = Math.min(amount, goal.remaining);
  const completes = contribution >= goal.remaining;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (amount <= 0) {
      setError("Enter an amount above zero.");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await api<{ completed?: boolean; contribution?: number; message?: string }>(`/api/goals/${goal.id}/contribute`, {
      method: "POST",
      body: { amount },
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.push({
      title: completes ? `Goal reached: ${goal.name}` : "Contribution recorded",
      description: completes
        ? `${formatINR(goal.remaining)} added as savings. ${goal.name} is fully funded.`
        : `${formatINR(contribution)} added toward ${goal.name}. ${formatINR(Math.max(0, goal.remaining - contribution))} still to go.`,
      tone: "success",
    });
    onDone();
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={`Contribute to ${goal.name}`}
      description={`${formatINR(goal.currentAmount)} saved of ${formatINR(goal.targetAmount)} · ${formatINR(goal.remaining)} remaining.`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="contribute-form" loading={saving}>
            {!saving ? <PiggyBank className="size-4" /> : null}
            Add contribution
          </Button>
        </>
      }
    >
      <form id="contribute-form" onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="contribute-amount" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
            Amount to add now
          </label>
          <RupeeInput id="contribute-amount" value={amount} onChange={setAmount} ariaLabel="Contribution amount" />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[
              { label: "This month's plan", value: goal.monthlyContribution },
              { label: "₹500", value: 500 },
              { label: "₹1,000", value: 1000 },
              { label: "₹2,500", value: 2500 },
              { label: "Finish goal", value: goal.remaining },
            ]
              .filter((item) => item.value > 0)
              .map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setAmount(Math.min(item.value, 10_000_000))}
                  className="rounded-full border border-line-strong px-2.5 py-1 text-[0.7rem] text-muted transition-colors hover:border-brand/40 hover:text-ink"
                >
                  {item.label}
                </button>
              ))}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-white/[0.02] px-3.5 py-3 text-xs leading-relaxed text-muted">
          {amount > 0 ? (
            completes ? (
              <>
                This covers the remaining{" "}
                <span className="num font-semibold text-mint">{formatINR(goal.remaining)}</span> and completes the goal. The
                contribution is capped at what&apos;s still needed.
              </>
            ) : (
              <>
                Logs <span className="num font-semibold text-ink">{formatINR(contribution)}</span> as a savings transaction this
                month. After this, <span className="num font-semibold text-ink">{formatINR(Math.max(0, goal.remaining - contribution))}</span>{" "}
                remains.
              </>
            )
          ) : (
            "Enter an amount to see how it changes this goal."
          )}
        </div>
        {error ? (
          <p role="alert" className="flex items-start gap-2 text-xs text-coral">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" /> {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

function SavingsSimulator() {
  const [targetAmount, setTargetAmount] = useState(100_000);
  const [currentAmount, setCurrentAmount] = useState(10_000);
  const [monthly, setMonthly] = useState(5_000);
  const [months, setMonths] = useState(12);

  const result = useMemo(() => {
    const today = new Date();
    const targetDate = toDateKey(addMonths(new Date(today.getFullYear(), today.getMonth(), 1), Math.max(1, months)));
    const goal: Goal = {
      id: "simulator",
      name: "Your plan",
      targetAmount: Math.max(1, targetAmount),
      currentAmount: Math.min(currentAmount, Math.max(1, targetAmount)),
      targetDate,
      monthlyContribution: Math.max(0, monthly),
      priority: "medium",
      category: "other",
    };
    const plan = analyzeGoal(goal);
    const accumulated = Math.min(targetAmount, currentAmount + monthly * months);
    const shortfall = Math.max(0, targetAmount - (currentAmount + monthly * months));
    return { plan, targetDate, accumulated, shortfall };
  }, [targetAmount, currentAmount, monthly, months]);

  const { plan } = result;

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle
        title="Savings runway calculator"
        subtitle="Try a monthly amount and a timeframe to see whether a target is realistic. Pure arithmetic — no investment returns are assumed or promised."
        icon={Calculator}
        action={<Badge tone="outline">No returns assumed</Badge>}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sim-target" className="mb-1.5 block text-[0.76rem] font-medium text-muted">
                Target amount
              </label>
              <RupeeInput id="sim-target" value={targetAmount} onChange={setTargetAmount} ariaLabel="Simulator target amount" />
            </div>
            <div>
              <label htmlFor="sim-current" className="mb-1.5 block text-[0.76rem] font-medium text-muted">
                Already saved
              </label>
              <RupeeInput id="sim-current" value={currentAmount} onChange={setCurrentAmount} ariaLabel="Simulator amount already saved" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sim-monthly" className="mb-1.5 block text-[0.76rem] font-medium text-muted">
                Monthly set-aside
              </label>
              <RupeeInput id="sim-monthly" value={monthly} onChange={setMonthly} ariaLabel="Simulator monthly amount" />
            </div>
            <Field label="Timeframe" htmlFor="sim-months">
              <Select id="sim-months" value={String(months)} onChange={(event) => setMonths(Number(event.target.value))}>
                {[3, 6, 9, 12, 18, 24, 36, 48, 60].map((value) => (
                  <option key={value} value={value}>
                    {value} months
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Japan trip · ₹1,00,000", target: 100000, saved: 10000, m: 6000, months: 15 },
              { label: "Laptop · ₹65,000", target: 65000, saved: 0, m: 4500, months: 15 },
              { label: "Buffer top-up · ₹40,000", target: 40000, saved: 5000, m: 3000, months: 12 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setTargetAmount(preset.target);
                  setCurrentAmount(preset.saved);
                  setMonthly(preset.m);
                  setMonths(preset.months);
                }}
                className="rounded-full border border-line-strong px-2.5 py-1 text-[0.7rem] text-muted transition-colors hover:border-brand/40 hover:text-ink"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-navy-900/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[0.68rem] font-semibold tracking-[0.16em] text-brand uppercase">Projected at {monthLabel(result.targetDate.slice(0, 7))}</span>
            <Badge tone={result.shortfall === 0 ? "mint" : "amber"}>{plan.statusLabel}</Badge>
          </div>
          <p className="font-display num mt-3 text-3xl font-semibold text-ink">
            {formatINR(result.accumulated)}
            <span className="ml-2 text-sm font-normal text-muted">of {formatINR(Math.max(1, targetAmount))}</span>
          </p>
          <Progress
            value={plan.progressPct}
            className="mt-3 h-2.5"
            color={result.shortfall === 0 ? "#39D5B5" : "#F5B942"}
            label="Simulated savings progress"
          />
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-xs">
            <div>
              <dt className="text-dim">Set aside each month</dt>
              <dd className="num mt-0.5 text-sm font-semibold text-ink">{formatINR(monthly)}</dd>
            </div>
            <div>
              <dt className="text-dim">Needed to hit target by then</dt>
              <dd className="num mt-0.5 text-sm font-semibold text-brand">
                {result.shortfall === 0 ? "Already on pace" : `${formatINR(plan.requiredMonthly ?? 0)}/mo`}
              </dd>
            </div>
            <div>
              <dt className="text-dim">{result.shortfall === 0 ? "Surplus at deadline" : "Shortfall at deadline"}</dt>
              <dd className={cn("num mt-0.5 text-sm font-semibold", result.shortfall === 0 ? "text-mint" : "text-amber")}>
                {formatINR(Math.abs(currentAmount + monthly * months - targetAmount))}
              </dd>
            </div>
            <div>
              <dt className="text-dim">At this monthly amount</dt>
              <dd className="num mt-0.5 text-sm font-semibold text-ink">
                {plan.projectedDate ? `${plan.monthsToFinish ?? 0} mo → ${formatDateShort(plan.projectedDate)}` : "Never at ₹0/mo"}
              </dd>
            </div>
          </dl>
          <p className="mt-4 flex items-start gap-2 text-[0.7rem] leading-relaxed text-dim">
            <TrendingUp className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
            {result.shortfall === 0
              ? `Saving ${formatINR(monthly)} a month reaches your target of ${formatINR(targetAmount)} on time. If your income changes, update your plan so the budgets stay honest.`
              : `You'd be ${formatINR(result.shortfall)} short by ${monthLabel(result.targetDate.slice(0, 7))}. Either raise the monthly amount to about ${formatINR(plan.requiredMonthly ?? 0)}, extend the timeframe, or lower the target.`}{" "}
            Calculations ignore interest, inflation and investment returns; they are not a promise or advice.
          </p>
        </div>
      </div>
      <p className="mt-4 flex items-start gap-2 text-[0.68rem] leading-relaxed text-dim">
        <CalendarDays className="mt-0.5 size-3 shrink-0" />
        Simulator inputs stay in your browser and aren&apos;t saved to your account.
      </p>
    </Card>
  );
}
