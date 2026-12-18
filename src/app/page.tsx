import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  CalendarRange,
  Check,
  FlaskConical,
  Lock,
  PieChart,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingDown,
  Wallet,
} from "lucide-react";
import { Wordmark, OrbitMark } from "@/components/brand";
import { getSessionUser } from "@/lib/auth/session";
import { buttonClasses } from "@/components/button-classes";
import { DEMO_ACCOUNT, DEMO_DISCLOSURE } from "@/lib/constants";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: Wallet,
    title: "Real safe-to-spend",
    body: "Take-home pay minus essentials, EMIs, planned savings and a safety buffer. The number you see is what is genuinely free to spend — nothing borrowed from your emergency fund.",
    accent: "text-brand",
  },
  {
    icon: ShoppingBag,
    title: "Budget-aware shopping",
    body: "Every product is checked against the remaining budget of its category. If ₹1,349 doesn't fit your ₹1,260 electronics envelope, ORBIT says so instead of calling it affordable.",
    accent: "text-violet",
  },
  {
    icon: TrendingDown,
    title: "Explainable price calls",
    body: "Buy now, wait or track — decided by ordered rules over 90 days of price history with visible reasons and confidence. No invented discounts, no future price promises.",
    accent: "text-mint",
  },
  {
    icon: BellRing,
    title: "Alerts & wishlists",
    body: "Set target prices, log what you've already set aside, and turn a wishlist item into a monthly savings goal when it's worth waiting for.",
    accent: "text-amber",
  },
  {
    icon: Target,
    title: "Goals that keep up",
    body: "Emergency fund sized at 3, 6 or 12 months of essentials, plus dated goals that show the monthly contribution needed to stay on schedule.",
    accent: "text-rose",
  },
  {
    icon: CalendarRange,
    title: "Monthly review & assistant",
    body: "See planned versus actual spending by category with observations drawn only from your recorded data. Ask ORBIT questions and get calculations, not guesses.",
    accent: "text-brand",
  },
];

const STEPS = [
  {
    n: "01",
    title: "Map your money in 8 short steps",
    body: "Income, rent and bills, food, commute (with a live fare & fuel estimator), EMIs, lifestyle, savings and what matters to you.",
  },
  {
    n: "02",
    title: "Get a plan you can defend",
    body: "ORBIT protects your savings target and buffer first, then splits what's left across ten flexible categories you can tune to the rupee.",
  },
  {
    n: "03",
    title: "Shop — or wait — with reasons",
    body: "Compare demo listings, read simulated price history, track a target price, or save toward it monthly. Mark an affordable purchase and your budgets update instantly.",
  },
];

const PRINCIPLES = [
  "Emergency fund never counted as spendable",
  "No live retailer scraping — approved feeds only",
  "Every price observation labelled as demo data",
  "Full data export-free deletion in Settings",
];

export default async function LandingPage() {
  const user = await getSessionUser();

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-navy-900">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[880px] hero-glow" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] panel-grid opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />

      {/* Header */}
      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Wordmark showTag />
        <nav className="hidden items-center gap-7 text-sm text-muted md:flex" aria-label="Landing">
          <a href="#how" className="transition-colors hover:text-ink">How it works</a>
          <a href="#features" className="transition-colors hover:text-ink">Features</a>
          <a href="#principles" className="transition-colors hover:text-ink">Principles</a>
          <a href="#demo" className="transition-colors hover:text-ink">Demo data</a>
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <Link href="/dashboard" className={buttonClasses("primary", "md")}>
              Open ORBIT <ArrowRight className="size-4" />
            </Link>
          ) : (
            <>
              <Link href="/login" className={buttonClasses("ghost", "md", "hidden sm:inline-flex")}>
                Sign in
              </Link>
              <Link href="/login?demo=1" className={buttonClasses("primary", "md")}>
                Try the demo <ArrowRight className="size-4" />
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Hero */}
      <section className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pt-10 pb-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:pt-16 lg:pb-24">
        <div className="anim-fade-up min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/[0.07] px-3 py-1.5 text-xs font-semibold text-brand">
            <span className="pulse-dot size-1.5 rounded-full bg-brand" />
            India-first money &amp; shopping assistant
          </div>
          <h1 className="font-display mt-6 text-[1.85rem] leading-[1.08] font-semibold tracking-tight text-ink sm:text-5xl lg:text-[3.6rem]">
            Know what you can afford.
            <span className="text-gradient block">Discover what is worth buying.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            ORBIT turns your take-home pay into a clear safe-to-spend number, protects your savings and emergency fund,
            then helps you shop — with budgets that are actually yours and price signals explained in plain language.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/login?demo=1" className={buttonClasses("primary", "lg", "w-full sm:w-auto")}>
              Explore the live demo <ArrowRight className="size-4" />
            </Link>
            <Link href="/register" className={buttonClasses("secondary", "lg", "w-full sm:w-auto")}>
              Create your plan in 3 minutes
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-dim">
            <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-mint" /> No bank connection needed</span>
            <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-mint" /> INR, Indian pay cycles</span>
            <span className="inline-flex items-center gap-1.5"><FlaskConical className="size-3.5 text-amber" /> Demo data clearly labelled</span>
          </div>
        </div>

        {/* Hero visual */}
        <div className="anim-fade-up relative mx-auto w-full min-w-0 max-w-md [animation-delay:120ms] lg:max-w-none">
          <div className="absolute -inset-8 rounded-[2.5rem] bg-[radial-gradient(60%_60%_at_50%_35%,rgba(103,232,249,0.16),transparent_70%)] blur-2xl" />
          <div className="relative">
            <div className="card relative overflow-hidden p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-muted">
                  <OrbitMark className="size-5" /> Safe to spend · this month
                </div>
                <span className="rounded-full border border-line bg-white/[0.03] px-2 py-0.5 text-[0.62rem] font-semibold tracking-wide text-dim uppercase">
                  Demo profile
                </span>
              </div>
              <div className="font-display num mt-4 text-4xl font-semibold text-ink sm:text-5xl">₹12,110</div>
              <p className="mt-1.5 text-xs text-muted">After ₹36,140 essentials, ₹5,000 EMIs, ₹9,750 savings and a ₹2,000 buffer.</p>

              <div className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div className="h-full bg-[#67E8F9]" style={{ width: "55.6%" }} />
                <div className="h-full bg-[#8B7CFF]" style={{ width: "7.7%" }} />
                <div className="h-full bg-[#39D5B5]" style={{ width: "15%" }} />
                <div className="h-full bg-[#F5B942]" style={{ width: "3.1%" }} />
                <div className="h-full bg-[#FF7878]" style={{ width: "18.6%" }} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[0.7rem] text-muted sm:grid-cols-4">
                <span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-[#67E8F9]" /> Essentials</span>
                <span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-[#8B7CFF]" /> EMIs</span>
                <span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-[#39D5B5]" /> Savings</span>
                <span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-[#F5B942]" /> Buffer</span>
              </div>

              <div className="mt-6 rounded-2xl border border-brand/20 bg-brand/[0.05] p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[0.65rem] font-semibold tracking-[0.16em] text-brand uppercase">Fits your budget now</p>
                    <p className="mt-1 truncate text-sm font-medium text-ink">CoreLoop Resistance Bands Set</p>
                    <p className="mt-0.5 text-xs text-muted">₹699 · leaves ₹54 in Fitness</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-mint/15 px-2.5 py-1 text-[0.68rem] font-bold text-mint ring-1 ring-mint/25">
                    BUY NOW
                  </span>
                </div>
              </div>
            </div>

            {/* Supporting cards (non-overlapping) */}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="card p-3.5">
                <div className="flex items-center gap-2 text-[0.65rem] font-semibold tracking-wide text-amber uppercase">
                  <FlaskConical className="size-3.5" /> Wait on this
                </div>
                <p className="mt-1.5 text-sm font-semibold text-ink">Volt 20,000 mAh Power Bank</p>
                <p className="mt-0.5 text-xs text-muted">₹1,349 is ₹89 over your Electronics budget and 12.5% above its usual price.</p>
              </div>
              <div className="card p-3.5">
                <div className="flex items-center gap-2 text-[0.65rem] font-semibold tracking-wide text-mint uppercase">
                  <Target className="size-3.5" /> Goal on track
                </div>
                <p className="mt-1.5 text-sm font-semibold text-ink">Japan spring trip</p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div className="h-full w-[52%] rounded-full bg-gradient-to-r from-mint to-brand" />
                </div>
                <p className="mt-1.5 text-xs text-muted">₹52,000 of ₹1,00,000 saved</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Principles strip */}
      <section id="principles" className="relative z-10 border-y border-line bg-navy-800/50">
        <div className="mx-auto grid w-full max-w-6xl gap-4 px-5 py-8 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          {PRINCIPLES.map((principle, index) => {
            const Icon = [ShieldCheck, Lock, BadgeCheck, PieChart][index];
            return (
              <div key={principle} className="flex items-start gap-3">
                <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <Icon className="size-4" aria-hidden />
                </div>
                <p className="text-sm leading-snug font-medium text-ink/90">{principle}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="relative z-10 mx-auto w-full max-w-6xl px-5 py-20 sm:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.2em] text-brand uppercase">One plan, five connected surfaces</p>
          <h2 className="font-display mt-3 text-3xl font-semibold text-ink sm:text-4xl">
            A money plan that actually reaches the checkout.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted">
            Most budgeting apps stop at the dashboard. ORBIT carries the same numbers into shopping, price tracking and
            your goals — so a good price never quietly becomes a bad decision.
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="card card-hover p-5 sm:p-6">
              <div className={`flex size-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] ${feature.accent}`}>
                <feature.icon className="size-5" aria-hidden />
              </div>
              <h3 className="font-display mt-4 text-lg font-semibold text-ink">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
        <div className="card overflow-hidden p-6 sm:p-10">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-violet uppercase">How it works</p>
              <h2 className="font-display mt-3 text-3xl font-semibold text-ink">From salary slip to smart basket.</h2>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                The calculation engine is completely separate from the interface. That means the dashboard, shopping
                recommendations, assistant answers and monthly review all agree on every rupee.
              </p>
              <div className="mt-6 rounded-2xl border border-line bg-navy-900/60 p-4 font-mono text-[0.72rem] leading-relaxed text-muted">
                <span className="text-brand">safe-to-spend</span> = reliable income − essentials − EMIs − planned
                savings − safety buffer
              </div>
            </div>
            <ol className="space-y-5">
              {STEPS.map((step) => (
                <li key={step.n} className="flex gap-4">
                  <span className="font-display flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand/25 bg-brand/[0.07] text-sm font-bold text-brand">
                    {step.n}
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Demo disclosure */}
      <section id="demo" className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
        <div className="rounded-3xl border border-amber/20 bg-amber/[0.045] p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-amber uppercase">
                <FlaskConical className="size-4" /> {DEMO_DISCLOSURE}
              </span>
              <h2 className="font-display mt-3 text-2xl font-semibold text-ink">Honest about what this demo is — and isn&apos;t.</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                ORBIT ships with a fictional catalogue of 32 products and invented retailers (DemoKart, ShopSphere Demo,
                StyleLoop Demo, UrbanCart Demo). Price histories are generated by a deterministic simulation. No live
                retailer is connected, nothing is scraped, and no real offer or future price is claimed. Real adapters
                for Amazon, Flipkart, Myntra and AJIO exist as disabled interfaces until approved access is configured.
              </p>
              <p className="mt-2 text-xs text-dim">
                Sample account: {DEMO_ACCOUNT.email} · password shown on the sign-in screen. You can also create your
                own account and enter your own numbers.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col">
              <Link href="/login?demo=1" className={buttonClasses("primary", "lg")}>
                Open the demo dashboard <ArrowRight className="size-4" />
              </Link>
              <Link href="/register" className={buttonClasses("secondary", "lg")}>
                Start with my own numbers
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-xs text-dim sm:flex-row sm:px-8">
          <Wordmark />
          <p className="text-center">Built for India · All amounts in INR · Demo data only, not financial advice.</p>
          <div className="flex items-center gap-4">
            <Link href="/help" className="hover:text-ink">Help</Link>
            <Link href="/login" className="hover:text-ink">Sign in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
