"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Bookmark,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock,
  FlaskConical,
  Pause,
  PiggyBank,
  Play,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Target,
  Trash2,
} from "lucide-react";
import { SafeImage } from "@/components/safe-image";
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  DemoBanner,
  EmptyState,
  Field,
  InlineNote,
  Input,
  Progress,
  RupeeInput,
  Segmented,
  Select,
  Stat,
} from "@/components/ui";
import { useToast } from "@/components/toast";
import { api } from "@/lib/client/api";
import { computeSavePlan } from "@/lib/engine/goals";
import { cn, formatINR, formatPercent, timeAgo } from "@/lib/format";

export interface WatchAlert {
  id: string;
  productId: string;
  productName: string;
  brand: string;
  imageUrl: string;
  listingId: string;
  retailerId: string;
  retailerName: string;
  currentPrice: number;
  shippingCost: number;
  availability: "in_stock" | "out_of_stock";
  targetPrice: number;
  isActive: boolean;
  lastCheckedAt: string | null;
  lastNotifiedAt: string | null;
  lastTriggeredPrice: number | null;
  createdAt: string;
}

export interface WatchWishlist {
  id: string;
  productId: string;
  productName: string;
  brand: string;
  imageUrl: string;
  budgetLabel: string;
  listingId: string | null;
  retailerId: string | null;
  retailerName: string | null;
  currentPrice: number;
  shippingCost: number;
  availability: "in_stock" | "out_of_stock";
  targetPrice: number | null;
  priority: "high" | "medium" | "low";
  desiredDate: string | null;
  savedAmount: number;
  createdAt: string;
}

type Tab = "alerts" | "wishlist";

interface RefreshResult {
  checkedListings: number;
  changedListings: number;
  priceDrops: number;
  alertsChecked: number;
  alertsTriggered: number;
  notificationsCreated: number;
  refreshedAt: string;
  note: string;
}

export function WatchClient({
  alerts,
  wishlist,
  lastRefreshNote,
}: {
  alerts: WatchAlert[];
  wishlist: WatchWishlist[];
  lastRefreshNote?: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(() => (alerts.length > 0 || wishlist.length === 0 ? "alerts" : "wishlist"));
  const [busy, setBusy] = useState<"refresh" | "check" | null>(null);

  const activeAlerts = alerts.filter((alert) => alert.isActive).length;
  const watchingTotal = wishlist.reduce((total, item) => total + Math.max(0, item.currentPrice + item.shippingCost - item.savedAmount), 0);
  const savedTotal = wishlist.reduce((total, item) => total + item.savedAmount, 0);

  async function refreshPrices() {
    if (busy) return;
    setBusy("refresh");
    const result = await api<{ result: RefreshResult }>("/api/demo/refresh", { method: "POST" });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't refresh demo prices", description: result.error, tone: "error" });
      return;
    }
    const summary = result.data.result;
    toast.push({
      title: "Simulated price refresh complete",
      description: `${summary.checkedListings} demo listings checked · ${summary.changedListings} price changes · ${summary.priceDrops} drops · ${summary.alertsTriggered} alert signal${summary.alertsTriggered === 1 ? "" : "s"} · ${summary.notificationsCreated} notification${summary.notificationsCreated === 1 ? "" : "s"} created.`,
      tone: "success",
    });
    router.refresh();
  }

  async function checkAlerts() {
    if (busy) return;
    setBusy("check");
    const result = await api<{ result: { checked: number; signals: number; notificationsCreated: number; suppressedByPreference: number } }>(
      "/api/alerts/check",
      { method: "POST" },
    );
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't check alerts", description: result.error, tone: "error" });
      return;
    }
    const summary = result.data.result;
    toast.push({
      title: "Alerts re-checked",
      description: `${summary.checked} alerts checked · ${summary.signals} at or below target · ${summary.notificationsCreated} new notification${summary.notificationsCreated === 1 ? "" : "s"}${summary.suppressedByPreference > 0 ? ` · ${summary.suppressedByPreference} suppressed by your notification setting` : ""}.`,
      tone: summary.signals > 0 ? "success" : "info",
    });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <DemoBanner text="Prices, listings and price history on this page come from ORBIT's simulated demo feed. Refreshing prices does not contact any retailer." />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Active alerts"
          value={String(activeAlerts)}
          sub={`${alerts.length} total price alert${alerts.length === 1 ? "" : "s"}`}
          tone="brand"
          icon={BellRing}
        />
        <Stat
          label="Wishlist set aside"
          value={formatINR(savedTotal)}
          sub={`${formatINR(watchingTotal)} still to cover across ${wishlist.length} item${wishlist.length === 1 ? "" : "s"}`}
          tone="positive"
          icon={PiggyBank}
        />
        <Card className="flex flex-col justify-between gap-3 p-4">
          <p className="text-[0.7rem] font-medium tracking-wide text-muted uppercase">Demo feed controls</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void refreshPrices()} loading={busy === "refresh"} disabled={busy !== null}>
              {busy !== "refresh" ? <RefreshCw className="size-3.5" /> : null}
              Refresh demo prices
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void checkAlerts()} loading={busy === "check"} disabled={busy !== null}>
              {busy !== "check" ? <BellRing className="size-3.5" /> : null}
              Re-check alerts
            </Button>
          </div>
          <p className="text-[0.68rem] leading-relaxed text-dim">
            {lastRefreshNote ?? "Refreshing generates the next simulated observation for every listing and evaluates your alerts against it."}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          options={[
            { value: "alerts", label: `Price alerts (${alerts.length})`, icon: BellRing },
            { value: "wishlist", label: `Wishlist planner (${wishlist.length})`, icon: Bookmark },
          ]}
          value={tab}
          onChange={setTab}
          ariaLabel="Price watch sections"
        />
        <Link href="/shopping" className={buttonClasses("ghost", "sm")}>
          <ShoppingBag className="size-3.5" /> Find something to watch <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {tab === "alerts" ? (
        alerts.length === 0 ? (
          <EmptyState
            icon={BellRing}
            title="No price alerts yet"
            body="Open any product in Smart Shopping and choose 'Set alert' to name the price you'd pay. ORBIT will compare it with each simulated price refresh."
            action={
              <Link href="/shopping" className={buttonClasses("primary", "md")}>
                Browse demo products <ArrowRight className="size-4" />
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {alerts.map((alert) => (
              <AlertCard key={alert.id} alert={alert} />
            ))}
          </div>
        )
      ) : null}

      {tab === "wishlist" ? (
        wishlist.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="Your wishlist is empty"
            body="Add something you want but shouldn't buy yet. ORBIT works out what to set aside each month and can turn it into a savings goal."
            action={
              <Link href="/shopping" className={buttonClasses("primary", "md")}>
                Browse demo products <ArrowRight className="size-4" />
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {wishlist.map((item) => (
              <WishlistCard key={item.id} item={item} />
            ))}
          </div>
        )
      ) : null}

      <InlineNote tone="neutral" icon={ShieldCheck}>
        <span className="font-medium text-ink">Never borrowed from your future:</span> alerts and wishlist plans only suggest
        prices to watch and money to set aside. They never move your emergency fund or planned savings into spending money.
      </InlineNote>
    </div>
  );
}

function AlertCard({ alert }: { alert: WatchAlert }) {
  const router = useRouter();
  const toast = useToast();
  const [target, setTarget] = useState(alert.targetPrice);
  const [busy, setBusy] = useState<"target" | "toggle" | "delete" | null>(null);

  useEffect(() => {
    setTarget(alert.targetPrice);
  }, [alert.targetPrice]);

  const totalCost = alert.currentPrice + alert.shippingCost;
  const reached = alert.currentPrice <= alert.targetPrice;
  const statusLabel = !alert.isActive ? "Paused" : reached ? "Target reached" : "Watching";
  const statusTone = !alert.isActive ? "neutral" : reached ? "mint" : "cyan";
  const targetChanged = Math.round(target) !== Math.round(alert.targetPrice);

  async function saveTarget() {
    if (busy) return;
    if (target <= 0) {
      toast.push({ title: "Set a target above zero", description: "A price alert needs a positive target price.", tone: "error" });
      return;
    }
    setBusy("target");
    const result = await api<{ fired?: boolean; notificationsCreated?: number }>(`/api/alerts/${alert.id}`, {
      method: "PATCH",
      body: { targetPrice: target, isActive: true },
    });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't update alert", description: result.error, tone: "error" });
      return;
    }
    const fired = Boolean(result.data?.fired) || (result.data?.notificationsCreated ?? 0) > 0;
    toast.push({
      title: fired ? "Target reached at this price" : "Alert target updated",
      description: fired
        ? `Current demo price ${formatINR(alert.currentPrice)} is at or below ${formatINR(target)}.`
        : `ORBIT will notify you when the demo feed records ${formatINR(target)} or lower.`,
      tone: "success",
    });
    router.refresh();
  }

  async function toggleActive() {
    if (busy) return;
    setBusy("toggle");
    const next = !alert.isActive;
    const result = await api<{ fired?: boolean; notificationsCreated?: number }>(`/api/alerts/${alert.id}`, {
      method: "PATCH",
      body: { isActive: next },
    });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't update alert", description: result.error, tone: "error" });
      return;
    }
    toast.push({
      title: next ? "Alert resumed" : "Alert paused",
      description: next
        ? `Watching for ${formatINR(alert.targetPrice)} or lower${result.data?.fired ? " — target is already reached." : "."}`
        : "This alert won't notify you until you resume it.",
      tone: "info",
    });
    router.refresh();
  }

  async function remove() {
    if (busy) return;
    setBusy("delete");
    const result = await api(`/api/alerts/${alert.id}`, { method: "DELETE" });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't delete alert", description: result.error, tone: "error" });
      return;
    }
    toast.push({ title: "Alert deleted", description: `${alert.productName} on ${alert.retailerName} is no longer watched.`, tone: "info" });
    router.refresh();
  }

  const vsTargetPct = alert.targetPrice > 0 ? ((alert.currentPrice - alert.targetPrice) / alert.targetPrice) * 100 : 0;

  return (
    <Card className={cn("flex flex-col overflow-hidden", !alert.isActive && "opacity-80")}>
      <div className="flex gap-4 p-4 sm:p-5">
        <Link
          href={`/shopping/${alert.productId}`}
          className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-navy-950/60"
        >
          <SafeImage src={alert.imageUrl} alt={alert.productName} label={alert.brand} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[0.66rem] font-semibold tracking-[0.14em] text-dim uppercase">
                {alert.brand} · {alert.retailerName} (demo)
              </p>
              <Link href={`/shopping/${alert.productId}`} className="font-display mt-0.5 line-clamp-2 block text-base leading-snug font-semibold text-ink hover:text-brand">
                {alert.productName}
              </Link>
            </div>
            <Badge tone={statusTone}>{statusLabel}</Badge>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-xs text-muted">
              Now <span className="num text-base font-semibold text-ink">{formatINR(alert.currentPrice)}</span>
            </span>
            <span className="text-xs text-muted">
              Target <span className="num text-base font-semibold text-brand">{formatINR(alert.targetPrice)}</span>
            </span>
            <span className={cn("num text-xs font-semibold", reached ? "text-mint" : "text-amber")}>
              {reached ? `${formatINR(Math.max(0, alert.targetPrice - alert.currentPrice))} below target` : `${formatINR(alert.currentPrice - alert.targetPrice)} (${formatPercent(Math.abs(vsTargetPct), { decimals: 1 })}) above target`}
            </span>
          </div>
        </div>
      </div>

      <div className="mx-4 mb-4 rounded-xl border border-line bg-white/[0.02] px-3.5 py-3 sm:mx-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[130px] flex-1">
            <label htmlFor={`alert-target-${alert.id}`} className="mb-1.5 block text-[0.72rem] font-medium text-muted">
              Target price
            </label>
            <RupeeInput id={`alert-target-${alert.id}`} value={target} onChange={setTarget} ariaLabel={`Target price for ${alert.productName}`} />
          </div>
          <Button size="md" onClick={() => void saveTarget()} loading={busy === "target"} disabled={busy !== null || (!targetChanged && alert.isActive)}>
            {busy !== "target" ? <Check className="size-4" /> : null}
            {targetChanged ? "Save target" : "Target saved"}
          </Button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.68rem] text-dim">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" /> Last checked {alert.lastCheckedAt ? timeAgo(alert.lastCheckedAt) : "never"}
          </span>
          {alert.lastNotifiedAt ? (
            <span className="inline-flex items-center gap-1 text-mint">
              <CheckCircle2 className="size-3" /> Notified {timeAgo(alert.lastNotifiedAt)}
              {alert.lastTriggeredPrice ? ` at ${formatINR(alert.lastTriggeredPrice)}` : ""}
            </span>
          ) : (
            <span>Not notified yet</span>
          )}
          <span>Total with delivery {formatINR(totalCost)}</span>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
        <Link href={`/shopping/${alert.productId}`} className={buttonClasses("secondary", "sm")}>
          View product <ArrowUpRight className="size-3.5" />
        </Link>
        <Link href={`/demo-store/${alert.retailerId}/${alert.listingId}`} className={buttonClasses("ghost", "sm")}>
          <FlaskConical className="size-3.5" /> Demo store page
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => void toggleActive()} loading={busy === "toggle"} disabled={busy !== null}>
            {busy !== "toggle" ? alert.isActive ? <Pause className="size-3.5" /> : <Play className="size-3.5" /> : null}
            {alert.isActive ? "Pause" : "Resume"}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void remove()} loading={busy === "delete"} disabled={busy !== null} className="text-coral hover:bg-coral/10 hover:text-coral">
            <Trash2 className="size-3.5" /> Delete
          </Button>
        </div>
      </div>
    </Card>
  );
}

function WishlistCard({ item }: { item: WatchWishlist }) {
  const router = useRouter();
  const toast = useToast();
  const cost = item.currentPrice + item.shippingCost;

  const [target, setTarget] = useState(item.targetPrice ?? 0);
  const [saved, setSaved] = useState(item.savedAmount);
  const [priority, setPriority] = useState(item.priority);
  const [desiredDate, setDesiredDate] = useState(item.desiredDate ?? "");
  const [busy, setBusy] = useState<"save" | "convert" | "remove" | null>(null);

  useEffect(() => {
    setTarget(item.targetPrice ?? 0);
    setSaved(item.savedAmount);
    setPriority(item.priority);
    setDesiredDate(item.desiredDate ?? "");
  }, [item]);

  const effectiveCost = target > 0 && target < cost ? target : cost;
  const plan = computeSavePlan({ cost: effectiveCost, saved, desiredDate: desiredDate || null });
  const dirty =
    Math.round(target) !== Math.round(item.targetPrice ?? 0) ||
    Math.round(saved) !== Math.round(item.savedAmount) ||
    priority !== item.priority ||
    (desiredDate || null) !== (item.desiredDate ?? null);

  async function savePlan() {
    if (busy) return;
    setBusy("save");
    const result = await api(`/api/wishlist/${item.id}`, {
      method: "PATCH",
      body: {
        targetPrice: target > 0 ? target : null,
        savedAmount: saved,
        priority,
        desiredDate: desiredDate || null,
      },
    });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't save wishlist plan", description: result.error, tone: "error" });
      return;
    }
    toast.push({ title: "Wishlist plan saved", description: `${item.productName} updated.`, tone: "success" });
    router.refresh();
  }

  async function convertToGoal() {
    if (busy) return;
    setBusy("convert");
    const monthly = plan.monthlyNeeded && plan.monthlyNeeded > 0 ? plan.monthlyNeeded : undefined;
    const result = await api<{ goalId: string; monthlyContribution: number; targetAmount: number }>(`/api/wishlist/${item.id}/convert`, {
      method: "POST",
      body: monthly ? { monthlyContribution: monthly } : {},
    });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't turn into a goal", description: result.error, tone: "error" });
      return;
    }
    toast.push({
      title: "Saved as a goal",
      description: `"Buy ${item.productName}" now targets ${formatINR(result.data.targetAmount)} with ${formatINR(result.data.monthlyContribution)}/month suggested. Track it under Goals & Savings.`,
      tone: "success",
    });
    router.refresh();
  }

  async function remove() {
    if (busy) return;
    setBusy("remove");
    const result = await api(`/api/wishlist/${item.id}`, { method: "DELETE" });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't remove item", description: result.error, tone: "error" });
      return;
    }
    toast.push({ title: "Removed from wishlist", description: `${item.productName} was removed.`, tone: "info" });
    router.refresh();
  }

  const priorityTone = priority === "high" ? "amber" : priority === "medium" ? "cyan" : "neutral";

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex gap-4 p-4 sm:p-5">
        <Link href={`/shopping/${item.productId}`} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-navy-950/60">
          <SafeImage src={item.imageUrl} alt={item.productName} label={item.brand} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[0.66rem] font-semibold tracking-[0.14em] text-dim uppercase">
                {item.brand} · {item.budgetLabel} budget
              </p>
              <Link href={`/shopping/${item.productId}`} className="font-display mt-0.5 line-clamp-2 block text-base leading-snug font-semibold text-ink hover:text-brand">
                {item.productName}
              </Link>
            </div>
            <Badge tone={priorityTone}>{priority} priority</Badge>
          </div>
          <p className="mt-2 text-xs text-muted">
            {item.retailerName ? (
              <>
                {item.retailerName} (demo) · now{" "}
                <span className="num font-semibold text-ink">{formatINR(cost)}</span> incl. delivery
              </>
            ) : (
              <>Listing unavailable right now</>
            )}
          </p>
          {target > 0 && target < cost ? (
            <p className="mt-1 text-[0.72rem] text-mint">
              Target {formatINR(target)} is {formatINR(cost - target)} below today&apos;s total — planning at your target.
            </p>
          ) : null}
        </div>
      </div>

      <div className="mx-4 mb-4 space-y-3.5 rounded-xl border border-line bg-white/[0.02] p-3.5 sm:mx-5 sm:p-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`wl-target-${item.id}`} className="mb-1.5 block text-[0.72rem] font-medium text-muted">
              Price target (optional)
            </label>
            <RupeeInput id={`wl-target-${item.id}`} value={target} onChange={setTarget} ariaLabel={`Price target for ${item.productName}`} />
          </div>
          <div>
            <label htmlFor={`wl-saved-${item.id}`} className="mb-1.5 block text-[0.72rem] font-medium text-muted">
              Set aside so far
            </label>
            <RupeeInput id={`wl-saved-${item.id}`} value={saved} onChange={setSaved} ariaLabel={`Amount set aside for ${item.productName}`} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority" htmlFor={`wl-priority-${item.id}`}>
            <Select id={`wl-priority-${item.id}`} value={priority} onChange={(event) => setPriority(event.target.value as WatchWishlist["priority"])}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </Field>
          <Field label="Desired by" htmlFor={`wl-date-${item.id}`} optional>
            <Input id={`wl-date-${item.id}`} type="date" value={desiredDate} onChange={(event) => setDesiredDate(event.target.value)} />
          </Field>
        </div>

        {/* Save plan preview */}
        <div className="rounded-xl border border-line bg-navy-900/50 p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted">
              Plan for <span className="num font-semibold text-ink">{formatINR(effectiveCost)}</span>
              {target > 0 && target < cost ? " (at your target)" : " (at today's total)"}
            </span>
            <span className="num font-semibold text-brand">{Math.round(plan.progressPct)}%</span>
          </div>
          <Progress value={plan.progressPct} className="mt-2 h-1.5" color="#8B7CFF" label={`${item.productName} savings progress`} />
          <div className="mt-2.5 grid gap-2 text-[0.72rem] sm:grid-cols-2">
            <p className="text-muted">
              {plan.remaining === 0 ? (
                <span className="font-medium text-mint">Fully set aside for this plan.</span>
              ) : (
                <>
                  Remaining: <span className="num font-semibold text-ink">{formatINR(plan.remaining)}</span>
                </>
              )}
            </p>
            <p className="text-muted sm:text-right">
              {plan.remaining === 0 ? (
                "Nothing more to save"
              ) : plan.monthlyNeeded !== null ? (
                <>
                  Save <span className="num font-semibold text-brand">{formatINR(plan.monthlyNeeded)}</span>/month
                  {plan.monthsLeft !== null ? ` for ~${plan.monthsLeft} month${plan.monthsLeft === 1 ? "" : "s"}` : ""}
                  {plan.deadlinePassed ? " · date already passed" : ""}
                </>
              ) : (
                "Add a desired-by date to see a monthly amount"
              )}
            </p>
          </div>
          {plan.deadlinePassed ? (
            <InlineNote tone="warning" icon={CircleAlert} className="mt-2.5">
              That desired date has already passed. Pick a future date to recalculate the monthly amount.
            </InlineNote>
          ) : null}
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
        <Button size="sm" onClick={() => void savePlan()} loading={busy === "save"} disabled={busy !== null || !dirty}>
          {busy !== "save" && dirty ? <Check className="size-3.5" /> : null}
          {dirty ? "Save plan" : "Plan saved"}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => void convertToGoal()} loading={busy === "convert"} disabled={busy !== null}>
          {busy !== "convert" ? <Target className="size-3.5" /> : null}
          Turn into goal
        </Button>
        <Link href={`/shopping/${item.productId}`} className={buttonClasses("ghost", "sm")}>
          <ArrowUpRight className="size-3.5" /> View
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void remove()}
          loading={busy === "remove"}
          disabled={busy !== null}
          className="ml-auto text-coral hover:bg-coral/10 hover:text-coral"
          aria-label={`Remove ${item.productName} from wishlist`}
        >
          <Trash2 className="size-3.5" /> Remove
        </Button>
      </div>
    </Card>
  );
}
