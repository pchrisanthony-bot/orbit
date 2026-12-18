import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Bookmark,
  ChevronDown,
  CircleHelp,
  Database,
  FlaskConical,
  Mail,
  MessageCircleQuestion,
  PiggyBank,
  Scale,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { buttonClasses } from "@/components/button-classes";
import { Card, DemoBanner, InlineNote, PageHeader, SectionTitle } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Help & Support" };
export const dynamic = "force-dynamic";

const FAQS: { question: string; answer: string; icon: typeof Wallet }[] = [
  {
    icon: Wallet,
    question: "How is “safe to spend” calculated?",
    answer:
      "Safe to spend = reliable income − essentials − EMIs and debt payments − planned savings − your safety buffer. Reliable income is your monthly take-home plus any additional reliable income; bonuses and variable pay are listed separately and never counted as spendable. Only the result is split across your ten flexible lifestyle categories.",
  },
  {
    icon: PiggyBank,
    question: "Why are my savings and emergency fund not counted as spendable?",
    answer:
      "ORBIT is designed to protect your future first. Planned savings, goal contributions, your emergency fund and your safety buffer are subtracted or ring-fenced before safe-to-spend is shown. Shopping checks only your remaining category budget — it never suggests pulling money from savings or your emergency fund to afford a purchase.",
  },
  {
    icon: Bookmark,
    question: "Why does an item say “Doesn't fit yet” or “Save for it”?",
    answer:
      "Every product belongs to a flexible budget category (for example, shoes come from Footwear). The check is: total cost (price + delivery) ≤ that category's remaining budget this month. If it's more, ORBIT won't call it affordable. Add it to your wishlist to set a target price, plan a monthly amount, or turn it into a savings goal.",
  },
  {
    icon: FlaskConical,
    question: "Are the products and prices real?",
    answer:
      "No. Every product, brand, retailer, rating, review count, price, trend and price history is fictional demo data generated for this MVP from a deterministic simulated provider (DemoKart, ShopSphere Demo, StyleLoop Demo and UrbanCart Demo). Pages show “DEMO DATA — NOT A LIVE RETAILER OFFER”. ORBIT does not scrape or query live retailer websites, and no purchase is placed or paid for.",
  },
  {
    icon: BellRing,
    question: "How do price alerts decide when to notify me?",
    answer:
      "An alert watches one listing against your target price. When ORBIT evaluates alerts — as soon as you create or edit an alert, when you refresh demo prices, or when you press “Re-check alerts” on Price Watch — it compares the recorded price with your target. If the price is at or below the target, it creates one in-app notification (when your price alert preference is on) and remembers what it last notified you about, so re-checking the same price doesn't spam you. These signals come from the simulated demo feed, not live prices.",
  },
  {
    icon: Sparkles,
    question: "What do “Buy now”, “Wait” and “Track price” mean?",
    answer:
      "They're rule-based labels from observed demo price history over a 90-day window. “Buy now” needs both enough observations and a price near its observed low or well below its median — and the purchase must fit your remaining category budget. “Wait” means the price is above its usual observed range or repeatedly traded lower. “Track price” means there's no strong signal yet, or the item doesn't fit your budget. You can also see “Not enough data” when history is too thin. Past prices don't guarantee future prices, and no discount or sale is invented.",
  },
  {
    icon: Scale,
    question: "How are my category budgets split?",
    answer:
      "ORBIT suggests weights across the ten flexible categories based on your typical lifestyle spending and your preference (saver, balanced or lifestyle-focused), then applies that percentage split to your flexible pool. You can override the split yourself in My Money → Category budgets. Unallocated money stays part of safe-to-spend but isn't assigned to a category until you allocate it. Saving a new plan automatically rebuilds suggested budgets from the new pool.",
  },
  {
    icon: PiggyBank,
    question: "How do goals, wishlist plans and contributions work?",
    answer:
      "Goals track a target amount, an optional target date and a monthly contribution. ORBIT calculates the monthly amount needed to hit the date (and any gap), or the projected finish date at your current pace. Logging a contribution reduces what remains and records a savings transaction for the current month. A wishlist item can be turned into a goal: the target becomes the item's current demo price, your saved amount becomes the starting balance, and the monthly plan is based on your desired date if you set one.",
  },
  {
    icon: Database,
    question: "Where is my data stored, and how do I delete it?",
    answer:
      "In this MVP your account, plan, transactions, wishlist, alerts and preferences are stored in a local SQLite database for the running app. No bank connection or external analytics receives it. In Settings → Data & demo you can clear all financial data (keeping your login) or delete your account and every record tied to it. The demo account can also be reset to its seeded sample state.",
  },
  {
    icon: MessageCircleQuestion,
    question: "Is the assistant a chatbot or financial adviser?",
    answer:
      "Neither. Ask ORBIT is a deterministic rules-based assistant: it parses your question and answers using the same financial engines, budgets, goals and demo price rules that power the rest of the app. It doesn't call an external language model, doesn't invent numbers, and doesn't give investment, tax, insurance or credit advice. It only shows the arithmetic from your own ORBIT data.",
  },
];

export default async function HelpPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Help & Support"
        title="How ORBIT thinks about your money."
        subtitle="Plain answers about the rules behind safe-to-spend, budgets, price calls, alerts, goals and your data. Every calculation is visible in the app — nothing is a black box."
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/assistant" className="card card-hover group flex items-start gap-3.5 p-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand/25 bg-brand/10 text-brand">
            <MessageCircleQuestion className="size-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-ink group-hover:text-brand">Ask ORBIT</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">Ask about your safe-to-spend, a budget change, a goal or a product.</p>
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand">
              Open assistant <ArrowRight className="size-3.5" />
            </span>
          </div>
        </Link>
        <Link href="/money" className="card card-hover group flex items-start gap-3.5 p-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-mint/25 bg-mint/10 text-mint">
            <Wallet className="size-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-ink group-hover:text-brand">Check your plan</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">Edit income, rent, EMIs and budgets, and watch safe-to-spend recalculate live.</p>
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand">
              Open My Money <ArrowRight className="size-3.5" />
            </span>
          </div>
        </Link>
        <Link href="/settings?tab=data" className="card card-hover group flex items-start gap-3.5 p-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet/25 bg-violet/10 text-[#b9b0ff]">
            <Settings2 className="size-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-ink group-hover:text-brand">Data & preferences</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">Manage notifications, shopping preferences, demo data and account deletion.</p>
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand">
              Open settings <ArrowRight className="size-3.5" />
            </span>
          </div>
        </Link>
      </div>

      <section>
        <SectionTitle
          title="Frequently asked questions"
          subtitle="Tap a question to expand it."
          icon={CircleHelp}
        />
        <div className="space-y-2.5">
          {FAQS.map((faq) => {
            const Icon = faq.icon;
            return (
              <details key={faq.question} className="group overflow-hidden rounded-2xl border border-line bg-panel/80 open:border-brand/25">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.025] sm:px-5 [&::-webkit-details-marker]:hidden">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white/[0.03] text-brand">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">{faq.question}</span>
                  <ChevronDown className="size-4 shrink-0 text-dim transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="border-t border-line px-4 py-4 pl-[3.75rem] text-sm leading-relaxed text-muted sm:px-5 sm:pl-[4.25rem]">
                  {faq.answer}
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <DemoBanner
        text="ORBIT's shopping catalogue, retailers and price history are simulated for this MVP. Nothing here is a live retailer offer, and ORBIT never scrapes retailer sites."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <SectionTitle title="Still stuck?" icon={Mail} />
          <p className="text-sm leading-relaxed text-muted">
            Support contact is a placeholder in this MVP — there is no staffed inbox or live chat. For product or technical
            questions, start with{" "}
            <Link href="/assistant" className="font-semibold text-brand underline-offset-2 hover:underline">
              Ask ORBIT
            </Link>{" "}
            (it answers from your actual plan), or check the project README and architecture notes that ship with the codebase.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/assistant" className={buttonClasses("primary", "md")}>
              <Sparkles className="size-4" /> Ask ORBIT
            </Link>
            <Link href="/settings" className={buttonClasses("secondary", "md")}>
              <Settings2 className="size-4" /> Open settings
            </Link>
          </div>
        </Card>
        <Card className="p-5 sm:p-6">
          <SectionTitle title="Good to know" icon={ShieldCheck} />
          <ul className="space-y-2.5 text-xs leading-relaxed text-muted">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-mint" />
              ORBIT gives general planning calculations for Indian rupees. It is not investment, tax, insurance or credit advice
              and doesn&apos;t recommend specific financial products.
            </li>
            <li className="flex items-start gap-2">
              <BellRing className="mt-0.5 size-3.5 shrink-0 text-brand" />
              Notifications are in-app only in this MVP. Email delivery needs a configured provider and isn&apos;t switched on.
            </li>
            <li className="flex items-start gap-2">
              <Database className="mt-0.5 size-3.5 shrink-0 text-violet" />
              ORBIT doesn&apos;t connect to bank accounts or credit bureaus. Everything is calculated from what you enter and the
              spending you log.
            </li>
          </ul>
          <InlineNote tone="info" className="mt-4">
            Signed in as {user.name} ({user.email}). Your data is visible to you under Settings → Data &amp; demo.
          </InlineNote>
        </Card>
      </div>
    </div>
  );
}
