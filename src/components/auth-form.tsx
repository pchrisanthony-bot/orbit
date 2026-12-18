"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, FlaskConical, Loader2, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/client/api";
import { DEMO_ACCOUNT } from "@/lib/constants";

export function AuthForm({ mode, autoDemo = false }: { mode: "login" | "register"; autoDemo?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const autoStarted = useRef(false);

  const isRegister = mode === "register";

  async function enterDemo() {
    if (demoLoading || submitting) return;
    setError(null);
    setDemoLoading(true);
    const result = await api("/api/auth/demo", { method: "POST" });
    if (!result.ok) {
      setError(result.error);
      setDemoLoading(false);
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }

  useEffect(() => {
    if (autoDemo && !autoStarted.current) {
      autoStarted.current = true;
      void enterDemo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDemo]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || demoLoading) return;
    setError(null);

    if (isRegister) {
      if (name.trim().length < 2) return setError("Enter your name (at least 2 characters).");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address.");
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        return setError("Use at least 8 characters with one letter and one number.");
      }
    } else if (!email.trim() || !password) {
      return setError("Enter your email and password.");
    }

    setSubmitting(true);
    const result = isRegister
      ? await api("/api/auth/register", { method: "POST", body: { name, email, password } })
      : await api("/api/auth/login", { method: "POST", body: { email, password } });

    if (!result.ok) {
      setError(result.error);
      setSubmitting(false);
      return;
    }
    router.replace(isRegister ? "/onboarding" : "/dashboard");
    router.refresh();
  }

  const busy = submitting || demoLoading;

  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[1.02fr_0.98fr]">
      {/* Showcase panel */}
      <aside className="relative hidden overflow-hidden border-r border-line bg-navy-950 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute inset-0 hero-glow" />
        <div className="pointer-events-none absolute inset-0 panel-grid opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="relative">
          <Wordmark showTag />
        </div>
        <div className="relative max-w-lg">
          <p className="text-xs font-semibold tracking-[0.2em] text-brand uppercase">Money, made clear</p>
          <h2 className="font-display mt-4 text-4xl leading-[1.1] font-semibold text-ink">
            Your salary has a plan.
            <span className="text-gradient block">Your shopping should follow it.</span>
          </h2>
          <p className="mt-5 text-base leading-relaxed text-muted">
            ORBIT protects essentials, EMIs, savings and your safety buffer first — then tells you what&apos;s genuinely
            safe to spend and which demo listings are actually worth buying.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-ink/85">
            {[
              "Safe-to-spend recalculated live as you edit your plan",
              "Every recommendation shows the reasons and the maths",
              "Emergency fund and savings are never treated as spendable",
              "Set up in 8 short steps — no bank connection needed",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative rounded-2xl border border-violet/25 bg-violet/[0.07] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#c2bbff] uppercase">
            <Sparkles className="size-4" aria-hidden /> Demo account
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            <span className="font-medium text-ink">Aarav Mehta</span> · {DEMO_ACCOUNT.email} · password{" "}
            <span className="font-mono text-ink">OrbitDemo#2026</span>
          </p>
          <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-dim">
            <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-amber" aria-hidden />
            Products, retailers and price histories in this environment are fictional and simulated. Nothing here is a
            live retailer offer or financial advice.
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <section className="relative flex min-h-dvh flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <Wordmark />
          </div>
          <Link href="/" className="text-sm text-muted transition-colors hover:text-ink">
            ← Back to home
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <div className="anim-fade-up">
            <h1 className="font-display text-3xl font-semibold text-ink">
              {isRegister ? "Create your ORBIT account" : "Welcome back"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {isRegister
                ? "One account holds your plan, budgets, goals, wishlist and alerts. It takes about 3 minutes to set up."
                : "Sign in to see your plan, or jump straight into the seeded demo account."}
            </p>

            <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
              {isRegister ? (
                <Field label="Full name" htmlFor="auth-name">
                  <Input
                    id="auth-name"
                    name="name"
                    autoComplete="name"
                    placeholder="e.g. Priya Sharma"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    disabled={busy}
                    required
                  />
                </Field>
              ) : null}

              <Field label="Email address" htmlFor="auth-email">
                <Input
                  id="auth-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={busy}
                  required
                />
              </Field>

              <Field
                label="Password"
                htmlFor="auth-password"
                hint={isRegister ? "At least 8 characters, including a letter and a number." : undefined}
              >
                <div className="relative">
                  <Input
                    id="auth-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    placeholder={isRegister ? "Create a password" : "Your password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={busy}
                    className="pr-11"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-2 text-dim transition-colors hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>

              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-coral/30 bg-coral/[0.08] px-3.5 py-2.5 text-sm text-coral"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{error}</span>
                </div>
              ) : null}

              <Button type="submit" size="lg" loading={submitting} disabled={busy} className="w-full">
                {isRegister ? "Create account & build my plan" : "Sign in"}
                {!submitting ? <ArrowRight className="size-4" /> : null}
              </Button>
            </form>

            <div className="my-6 flex items-center gap-3 text-[0.68rem] font-semibold tracking-[0.16em] text-dim uppercase">
              <span className="h-px flex-1 bg-line" />
              or explore first
              <span className="h-px flex-1 bg-line" />
            </div>

            <Button variant="secondary" size="lg" className="w-full" onClick={enterDemo} disabled={busy} loading={demoLoading}>
              {!demoLoading ? <Sparkles className="size-4 text-violet" /> : null}
              {demoLoading ? "Setting up your demo…" : "Enter the demo account"}
            </Button>
            <p className="mt-2.5 text-center text-xs leading-relaxed text-dim">
              Loads a sample Bengaluru-style plan with simulated demo prices. No sign-up needed.
            </p>

            <p className="mt-8 text-center text-sm text-muted">
              {isRegister ? "Already have an account?" : "New to ORBIT?"}{" "}
              <Link href={isRegister ? "/login" : "/register"} className="font-semibold text-brand hover:underline">
                {isRegister ? "Sign in" : "Create an account"}
              </Link>
            </p>
          </div>
        </div>

        {demoLoading ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 backdrop-blur-sm" role="status" aria-live="polite">
            <div className="flex items-center gap-3 rounded-2xl border border-line-strong bg-panel px-5 py-4 text-sm text-ink">
              <Loader2 className="size-4 animate-spin text-brand" aria-hidden />
              Preparing your demo plan…
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
