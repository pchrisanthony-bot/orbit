"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CreditCard,
  Home,
  PiggyBank,
  Save,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  TrainFront,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Wordmark } from "@/components/brand";
import { Badge, Button, Card, InlineNote, Progress } from "@/components/ui";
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
import { api } from "@/lib/client/api";
import { calculateFinancials } from "@/lib/engine/finance";
import { getAllocationForUser } from "@/lib/engine/budgets";
import type { FinancialProfile } from "@/lib/engine/types";
import { cn, formatINR, formatPercent, getGreeting } from "@/lib/format";

interface StepDef {
  key: string;
  title: string;
  blurb: string;
  icon: LucideIcon;
}

const STEPS: StepDef[] = [
  {
    key: "income",
    title: "What lands in your account?",
    blurb: "Start with your reliable monthly take-home. Bonuses are listed separately and never counted as spendable.",
    icon: Wallet,
  },
  {
    key: "home",
    title: "Where you live & the bills that follow",
    blurb: "Rent or maintenance plus utilities are essential costs — they come out before anything flexible.",
    icon: Home,
  },
  {
    key: "food",
    title: "Food: essential vs. flexible",
    blurb: "Groceries and office meals are essentials. Eating out and delivery are flexible lifestyle spending.",
    icon: UtensilsCrossed,
  },
  {
    key: "commute",
    title: "How you get to work",
    blurb: "Pick your usual mode and ORBIT estimates the monthly cost from fares, passes, fuel or cab fares.",
    icon: TrainFront,
  },
  {
    key: "debt",
    title: "EMIs, cards & protection",
    blurb: "Loan EMIs, credit-card payments, insurance and other must-pay costs reduce your safe-to-spend.",
    icon: CreditCard,
  },
  {
    key: "lifestyle",
    title: "What a typical month looks like",
    blurb: "These shape how your safe-to-spend pool is split across categories. They are not subtracted again.",
    icon: ShoppingBag,
  },
  {
    key: "savings",
    title: "Pay yourself first",
    blurb: "Your savings target, safety buffer and emergency-fund target are protected before lifestyle spending.",
    icon: PiggyBank,
  },
  {
    key: "preferences",
    title: "Make the plan yours",
    blurb: "Choose what matters and ORBIT will shape your flexible budgets around it. Check the live preview, then finish.",
    icon: SlidersHorizontal,
  },
];

const SAVINGS_MODES = ["percent", "amount"] as const;

export function OnboardingWizard({
  userName,
  initialProfile,
}: {
  userName: string;
  initialProfile: FinancialProfile;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<FinancialProfile>(() => ({
    ...initialProfile,
    // Guard against older saved rows missing nested commute fields.
    commute: { ...initialProfile.commute, mode: initialProfile.transportMode },
  }));
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"finish" | "draft" | null>(null);
  const [savedDraft, setSavedDraft] = useState(false);
  const topRef = useRef<HTMLDivElement | null>(null);

  const update = (patch: Partial<FinancialProfile>) => {
    setSavedDraft(false);
    setProfile((current) => ({
      ...current,
      ...patch,
      ...(patch.commute ? { commute: { ...current.commute, ...patch.commute } } : null),
    }));
  };

  const summary = useMemo(() => calculateFinancials(profile, []), [profile]);
  const allocation = useMemo(
    () => getAllocationForUser({ profile, summary, spentByCategory: {} }).allocation,
    [profile, summary],
  );

  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step]);

  function validate(target: number): string | null {
    if (target === 0 && profile.monthlyTakeHome + profile.additionalIncome <= 0) {
      return "Add your monthly take-home pay (or reliable additional income) to continue.";
    }
    if (profile.savingsMode === "percent" && profile.savingsValue > 100) {
      return "Your savings percentage can't be more than 100% of income.";
    }
    if (!SAVINGS_MODES.includes(profile.savingsMode)) return "Pick how you want to set your savings target.";
    return null;
  }

  function goTo(target: number) {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, target));
    if (clamped > step) {
      const message = validate(step);
      if (message) {
        setError(message);
        return;
      }
    }
    setError(null);
    setStep(clamped);
    setMaxStep((current) => Math.max(current, clamped));
  }

  async function saveDraft() {
    setBusy("draft");
    setError(null);
    const result = await api("/api/profile", {
      method: "PUT",
      body: { profile, complete: false },
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSavedDraft(true);
  }

  async function finish() {
    const message = validate(step);
    if (message) {
      setError(message);
      return;
    }
    setBusy("finish");
    setError(null);
    const result = await api("/api/profile", {
      method: "PUT",
      body: { profile, complete: true },
    });
    if (!result.ok) {
      setError(result.error);
      setBusy(null);
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }

  const current = STEPS[step];
  const StepIcon = current.icon;
  const last = step === STEPS.length - 1;
  const previewCategories = [...allocation.categories].sort((a, b) => b.allocated - a.allocated);

  return (
    <div className="relative min-h-dvh bg-navy-900">
      <div className="pointer-events-none fixed inset-0 hero-glow opacity-80" />
      <div className="relative mx-auto w-full max-w-6xl px-4 py-6 sm:px-7 sm:py-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Wordmark href="/onboarding" showTag />
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted sm:inline">
              Step <span className="num font-semibold text-ink">{step + 1}</span> of {STEPS.length}
            </span>
            <Button variant="ghost" size="sm" onClick={saveDraft} loading={busy === "draft"} disabled={busy !== null}>
              {busy !== "draft" ? <Save className="size-3.5" /> : null}
              {savedDraft ? "Draft saved" : "Save draft"}
            </Button>
          </div>
        </header>

        <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_340px]">
          {/* Left: wizard */}
          <div ref={topRef} className="scroll-mt-6">
            {/* Stepper */}
            <nav aria-label="Setup progress" className="mb-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-[0.68rem] font-semibold tracking-[0.18em] text-brand uppercase">Build your plan</span>
                <span className="num text-xs text-muted">{Math.round(((step + 1) / STEPS.length) * 100)}% complete</span>
              </div>
              <Progress
                value={((step + 1) / STEPS.length) * 100}
                label="Onboarding progress"
                barClassName="bg-gradient-to-r from-brand to-violet"
              />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {STEPS.map((item, index) => {
                  const done = index < step;
                  const active = index === step;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => goTo(index)}
                      disabled={index > Math.max(maxStep, step + 1)}
                      aria-label={`Step ${index + 1}: ${item.title}`}
                      aria-current={active ? "step" : undefined}
                      title={item.title}
                      className={cn(
                        "flex h-6 flex-1 items-center justify-center rounded-full border text-[0.62rem] font-semibold transition-all sm:flex-none sm:w-8",
                        active
                          ? "border-brand/60 bg-brand/15 text-brand"
                          : done
                            ? "border-mint/30 bg-mint/10 text-mint"
                            : "border-line bg-white/[0.02] text-dim hover:border-line-strong disabled:opacity-40",
                      )}
                    >
                      {done ? <Check className="size-3" strokeWidth={3} /> : index + 1}
                    </button>
                  );
                })}
              </div>
            </nav>

            <Card className="anim-fade-up p-5 sm:p-7" key={current.key}>
              <div className="flex items-start gap-3.5">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-brand/25 bg-brand/[0.08] text-brand">
                  <StepIcon className="size-5" aria-hidden />
                </div>
                <div className="min-w-0">
                  <p className="text-[0.68rem] font-semibold tracking-[0.16em] text-dim uppercase">
                    {getGreeting()}, {userName.split(" ")[0]} · Step {step + 1}
                  </p>
                  <h1 className="font-display mt-1 text-xl leading-tight font-semibold text-ink sm:text-2xl">
                    {current.title}
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{current.blurb}</p>
                </div>
              </div>

              <div className="mt-7">
                {step === 0 ? <IncomeFields value={profile} onChange={update} /> : null}
                {step === 1 ? <HousingFields value={profile} onChange={update} /> : null}
                {step === 2 ? <FoodFields value={profile} onChange={update} /> : null}
                {step === 3 ? <CommuteFields value={profile} onChange={update} /> : null}
                {step === 4 ? <DebtFields value={profile} onChange={update} /> : null}
                {step === 5 ? <LifestyleFields value={profile} onChange={update} /> : null}
                {step === 6 ? <SavingsFields value={profile} onChange={update} /> : null}
                {step === 7 ? <PreferenceFields value={profile} onChange={update} /> : null}
              </div>

              {error ? (
                <div
                  role="alert"
                  className="mt-6 rounded-xl border border-coral/30 bg-coral/[0.08] px-3.5 py-2.5 text-sm leading-relaxed text-coral"
                >
                  {error}
                </div>
              ) : null}

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <Button variant="ghost" onClick={() => goTo(step - 1)} disabled={step === 0 || busy !== null}>
                  <ArrowLeft className="size-4" /> Back
                </Button>
                <div className="flex items-center gap-2">
                  {!last ? (
                    <Button size="lg" onClick={() => goTo(step + 1)} disabled={busy !== null}>
                      Continue <ArrowRight className="size-4" />
                    </Button>
                  ) : (
                    <Button size="lg" onClick={finish} loading={busy === "finish"} disabled={busy !== null}>
                      {busy !== "finish" ? <Sparkles className="size-4" /> : null}
                      Create my plan
                    </Button>
                  )}
                </div>
              </div>
            </Card>

            <p className="mt-4 flex items-start gap-2 px-1 text-xs leading-relaxed text-dim">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden />
              Everything you type here is saved only to your ORBIT account. No bank connection, no live retailer feed, and
              no advisor sees it.
            </p>
          </div>

          {/* Right: live preview */}
          <aside className="lg:sticky lg:top-6 lg:self-start">
            <Card className="overflow-hidden p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[0.68rem] font-semibold tracking-[0.18em] text-brand uppercase">Live preview</p>
                <Badge tone="outline">updates as you type</Badge>
              </div>

              <p className="mt-4 text-xs text-muted">Safe to spend this month</p>
              <p className="font-display num mt-1 text-3xl font-semibold text-ink sm:text-4xl">
                {formatINR(summary.availableToSpend)}
              </p>
              {summary.isOvercommitted ? (
                <InlineNote tone="negative" className="mt-3">
                  Commitments exceed income by {formatINR(summary.shortfall)}. Your plan would be over-committed — trim
                  an expense or lower a savings target.
                </InlineNote>
              ) : (
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  After essentials, EMIs, planned savings and your buffer — the only money ORBIT will let you spend.
                </p>
              )}

              <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
                <PreviewRow label="Reliable income" value={formatINR(summary.income.reliable)} />
                <PreviewRow label="Essentials" value={`− ${formatINR(summary.essentials.total)}`} tone="muted" />
                <PreviewRow label="EMIs & debt" value={`− ${formatINR(summary.debt.total)}`} tone="muted" />
                <PreviewRow label="Planned savings" value={`− ${formatINR(summary.savings.plannedSavings)}`} tone="muted" />
                <PreviewRow label="Safety buffer" value={`− ${formatINR(summary.safetyBuffer)}`} tone="muted" />
              </dl>

              <div className="mt-5 border-t border-line pt-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold tracking-wide text-muted uppercase">How it gets split</span>
                  <span className="num text-dim">{allocation.pool > 0 ? "10 envelopes" : "—"}</span>
                </div>
                {allocation.pool <= 0 ? (
                  <p className="text-xs leading-relaxed text-dim">
                    Enter your income and expenses to see how your flexible pool is divided across categories.
                  </p>
                ) : (
                  <>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.05]">
                      {allocation.categories.map((category) => (
                        <div
                          key={category.key}
                          className="h-full"
                          style={{ width: `${category.share * 100}%`, background: category.color }}
                          title={`${category.label}: ${formatINR(category.allocated)}`}
                        />
                      ))}
                    </div>
                    <ul className="mt-3 space-y-1.5">
                      {previewCategories.slice(0, 5).map((category) => (
                        <li key={category.key} className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-2 text-muted">
                            <span className="size-2 shrink-0 rounded-full" style={{ background: category.color }} />
                            <span className="truncate">{category.label}</span>
                          </span>
                          <span className="num shrink-0 font-medium text-ink">{formatINR(category.allocated)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2.5 text-[0.7rem] leading-relaxed text-dim">
                      {formatPercent(previewCategories[0]?.share ? previewCategories[0].share * 100 : 0)} of your pool
                      goes to {previewCategories[0]?.label ?? "your top category"}.
                    </p>
                  </>
                )}
              </div>

              <InlineNote tone="info" className="mt-5" icon={ShieldCheck}>
                Emergency fund and savings are protected — they never count as spendable.
              </InlineNote>
            </Card>

            {profile.monthlyTakeHome > 0 ? (
              <p className="mt-3 px-1 text-[0.7rem] leading-relaxed text-dim">
                Planning with {formatINR(summary.income.reliable)}/month reliable income · savings target{" "}
                {formatINR(summary.savings.targetFromInput)}
                {summary.income.variable > 0 ? ` · ${formatINR(summary.income.variable)} variable pay excluded` : ""}.
              </p>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}

function PreviewRow({ label, value, tone }: { label: string; value: string; tone?: "muted" }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cn("num text-sm font-semibold", tone === "muted" ? "text-muted" : "text-ink")}>{value}</dd>
    </div>
  );
}
