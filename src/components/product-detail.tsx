"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BellRing,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  FlaskConical,
  Info,
  Landmark,
  PiggyBank,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { PriceHistoryChart } from "@/components/charts";
import { SafeImage } from "@/components/safe-image";
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  Chip,
  DemoBanner,
  Field,
  InlineNote,
  Input,
  Modal,
  Progress,
  RupeeInput,
  SectionTitle,
  Segmented,
  Select,
  type BadgeTone,
} from "@/components/ui";
import { useToast } from "@/components/toast";
import { api } from "@/lib/client/api";
import type { ListingView, ProductView } from "@/lib/catalog/types";
import type { PriceAction } from "@/lib/intelligence/recommendation";
import { cn, formatDateShort, formatINR, formatPercent } from "@/lib/format";

const ACTION_TONE: Record<PriceAction, BadgeTone> = {
  BUY_NOW: "mint",
  WAIT: "amber",
  TRACK_PRICE: "cyan",
  INSUFFICIENT_DATA: "neutral",
};

const WINDOWS = [
  { value: "30", label: "30 days" },
  { value: "60", label: "60 days" },
  { value: "90", label: "90 days" },
  { value: "180", label: "180 days" },
] as const;

type WindowKey = (typeof WINDOWS)[number]["value"];

const PROFILE_META: Record<ListingView["pricingProfile"], { label: string; tone: BadgeTone }> = {
  deal: { label: "Simulated deal pricing", tone: "mint" },
  fair: { label: "Simulated fair pricing", tone: "cyan" },
  high: { label: "Simulated high pricing", tone: "amber" },
};

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

export function ProductDetail({ product }: { product: ProductView }) {
  const router = useRouter();
  const toast = useToast();

  const [listingId, setListingId] = useState(product.bestListing.id);
  const [chartWindow, setChartWindow] = useState<WindowKey>("90");
  const [busy, setBusy] = useState<string | null>(null);

  // Wishlist editor
  const [wlTarget, setWlTarget] = useState(product.targetPrice ?? product.suggestedTarget);
  const [wlSaved, setWlSaved] = useState(product.savedAmount);
  const [wlPriority, setWlPriority] = useState(product.wishlistPriority);
  const [wlDate, setWlDate] = useState(product.wishlistDesiredDate ?? "");
  // Alert modal
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertTarget, setAlertTarget] = useState(product.targetPrice ?? product.suggestedTarget);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [alertSaving, setAlertSaving] = useState(false);

  useEffect(() => {
    setListingId((current) => (product.listings.some((listing) => listing.id === current) ? current : product.bestListing.id));
  }, [product]);

  useEffect(() => {
    setWlTarget(product.targetPrice ?? product.suggestedTarget);
    setWlSaved(product.savedAmount);
    setWlPriority(product.wishlistPriority);
    setWlDate(product.wishlistDesiredDate ?? "");
  }, [product]);

  const listing = useMemo(
    () => product.listings.find((item) => item.id === listingId) ?? product.bestListing,
    [product, listingId],
  );
  const isBest = listing.id === product.bestListing.id;
  const fitsSelected = listing.totalCost <= product.budget.remainingBefore;
  const remainingAfterSelected = product.budget.remainingBefore - listing.totalCost;

  const points = useMemo(() => {
    const history = listing.history ?? [];
    const days = Number(chartWindow);
    const cutoff = Date.now() - days * 86_400_000;
    return history
      .filter((point) => new Date(point.recordedAt).getTime() >= cutoff)
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
      .map((point) => ({
        date: point.date,
        label: formatDateShort(point.date),
        price: point.price,
      }));
  }, [listing, chartWindow]);

  const windowMedian = useMemo(() => medianOf(points.map((point) => point.price)), [points]);
  const windowLow = points.length > 0 ? Math.min(...points.map((point) => point.price)) : 0;
  const windowHigh = points.length > 0 ? Math.max(...points.map((point) => point.price)) : 0;
  const targetForChart = product.targetPrice && product.targetPrice > 0 ? product.targetPrice : product.suggestedTarget;

  const observationDays = product.bestListing.stats["90"].hasData ? product.bestListing.stats["90"].observations : 0;
  const statsList = (["30", "90", "180"] as const).map((key) => ({
    key,
    label: `${key}-day window`,
    stats: listing.stats[key],
  }));

  async function buyNow() {
    if (busy) return;
    setBusy("buy");
    const result = await api<{ message?: string }>("/api/purchases", {
      method: "POST",
      body: { productId: product.id, listingId: listing.id },
    });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Purchase not recorded", description: result.error, tone: "error" });
      router.refresh();
      return;
    }
    toast.push({
      title: `Bought ${product.name}`,
      description: `${formatINR(listing.totalCost)} recorded in ${product.budget.label}. ${formatINR(Math.max(0, remainingAfterSelected))} left in that budget.`,
      tone: "success",
    });
    router.refresh();
  }

  async function toggleWishlist() {
    if (busy) return;
    setBusy("wish");
    if (product.wishlisted && product.wishlistId) {
      const result = await api(`/api/wishlist/${product.wishlistId}`, { method: "DELETE" });
      setBusy(null);
      if (!result.ok) {
        toast.push({ title: "Couldn't update wishlist", description: result.error, tone: "error" });
        return;
      }
      toast.push({ title: "Removed from wishlist", description: `${product.name} was removed from your wishlist.`, tone: "info" });
    } else {
      const result = await api("/api/wishlist", {
        method: "POST",
        body: {
          productId: product.id,
          listingId: listing.id,
          targetPrice: wlTarget,
          priority: wlPriority,
          desiredDate: wlDate || null,
          savedAmount: wlSaved,
        },
      });
      setBusy(null);
      if (!result.ok) {
        toast.push({ title: "Couldn't save to wishlist", description: result.error, tone: "error" });
        return;
      }
      toast.push({ title: "Saved to wishlist", description: `${product.name} was added. Set a target price and saved amount to build a plan.`, tone: "success" });
    }
    router.refresh();
  }

  async function saveWishlistPlan() {
    if (busy || !product.wishlistId) return;
    if (wlSaved > listing.totalCost * 5) {
      toast.push({ title: "Check your saved amount", description: "That saved amount looks unusually large.", tone: "error" });
      return;
    }
    setBusy("wish-edit");
    const result = await api(`/api/wishlist/${product.wishlistId}`, {
      method: "PATCH",
      body: {
        targetPrice: wlTarget > 0 ? wlTarget : null,
        savedAmount: wlSaved,
        priority: wlPriority,
        desiredDate: wlDate || null,
        listingId: listing.id,
      },
    });
    setBusy(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't update wishlist", description: result.error, tone: "error" });
      return;
    }
    toast.push({ title: "Wishlist plan updated", description: "Target, saved amount and timing are saved.", tone: "success" });
    router.refresh();
  }

  async function saveAlert() {
    if (alertSaving) return;
    if (alertTarget <= 0) {
      setAlertError("Set a target price above zero.");
      return;
    }
    setAlertSaving(true);
    setAlertError(null);
    const result = await api<{ fired?: boolean; notificationsCreated?: number }>("/api/alerts", {
      method: "POST",
      body: { productId: product.id, listingId: listing.id, targetPrice: alertTarget },
    });
    setAlertSaving(false);
    if (!result.ok) {
      setAlertError(result.error);
      return;
    }
    const fired = Boolean(result.data.fired) || (result.data.notificationsCreated ?? 0) > 0;
    toast.push({
      title: fired ? "Target already reached" : "Price alert is on",
      description: fired
        ? `The current price is at or below ${formatINR(alertTarget)}. See Notifications.`
        : `ORBIT will watch ${listing.retailerName} (demo) for ${formatINR(alertTarget)} or lower.`,
      tone: "success",
    });
    setAlertOpen(false);
    router.refresh();
  }

  const rec = product.recommendation;
  const trendMeta =
    product.trend.label === "Rising"
      ? { icon: TrendingUp, className: "text-coral" }
      : product.trend.label === "Cooling"
        ? { icon: TrendingDown, className: "text-mint" }
        : { icon: Sparkles, className: "text-brand" };
  const TrendIcon = trendMeta.icon;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/shopping" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-ink">
          <ArrowLeft className="size-4" /> Back to Smart Shopping
        </Link>
        <DemoBanner compact />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* LEFT COLUMN */}
        <div className="min-w-0 space-y-5">
          <Card className="overflow-hidden">
            <div className="relative h-64 bg-navy-950/60 sm:h-80">
              <SafeImage src={product.imageUrl} alt={product.name} label={product.brand} />
              <div className="absolute top-4 left-4 flex flex-wrap gap-1.5">
                <Badge tone={fitsSelected ? "mint" : "amber"} className="bg-navy-950/85 backdrop-blur">
                  {fitsSelected ? "Fits this month" : "Doesn't fit yet"}
                </Badge>
                {product.condition === "refurbished" ? <Badge tone="violet">Refurbished</Badge> : null}
                {product.wishlisted ? (
                  <Badge tone="cyan" className="bg-navy-950/85 backdrop-blur">
                    <BookmarkCheck className="size-3" /> On wishlist
                  </Badge>
                ) : null}
              </div>
              <span className="absolute right-4 bottom-4 rounded-full bg-navy-950/80 px-3 py-1 text-[0.65rem] font-semibold tracking-wide text-amber uppercase backdrop-blur">
                Simulated product visual
              </span>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-[0.68rem] font-semibold tracking-[0.16em] text-dim uppercase">
                {product.brand} · {product.categoryLabel} · {product.gender === "unisex" ? "Unisex" : product.gender === "men" ? "Men" : "Women"}
              </p>
              <h1 className="font-display mt-1.5 text-2xl leading-tight font-semibold text-ink sm:text-3xl">{product.name}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Star className="size-4 fill-amber text-amber" aria-hidden />
                  <span className="num font-semibold text-ink">{product.rating.toFixed(1)}</span>
                  <span className="num text-xs text-muted">({product.reviewCount.toLocaleString("en-IN")} demo reviews)</span>
                </span>
                <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", trendMeta.className)}>
                  <TrendIcon className="size-4" aria-hidden />
                  {product.trend.label} · {product.trend.changePct > 0 ? "+" : ""}
                  {product.trend.changePct.toFixed(1)}% simulated trend
                </span>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted">{product.description}</p>

              <dl className="mt-5 grid gap-x-6 gap-y-2 border-t border-line pt-4 text-sm sm:grid-cols-2">
                {Object.entries(product.attributes).map(([key, value]) => (
                  <div key={key} className="flex items-start justify-between gap-3 py-1">
                    <dt className="text-xs text-dim capitalize">{key.replace(/_/g, " ")}</dt>
                    <dd className="text-right text-xs font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>

              {product.colors.length > 0 ? (
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-4">
                  <span className="mr-1 text-xs text-dim">Colours:</span>
                  {product.colors.map((color) => (
                    <span key={color} className="rounded-full border border-line bg-white/[0.03] px-2.5 py-1 text-xs text-muted">
                      {color}
                    </span>
                  ))}
                </div>
              ) : null}
              {product.tags.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {product.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-brand/[0.06] px-2.5 py-1 text-[0.68rem] text-brand/90">
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </Card>

          {/* Price history */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title="Observed price history"
              subtitle={`${listing.retailerName} (demo) · ${points.length} recorded observation${points.length === 1 ? "" : "s"} in the selected window. All prices are simulated.`}
              icon={TrendingDown}
              action={
                <Segmented
                  options={WINDOWS.map((window) => ({ value: window.value, label: window.label }))}
                  value={chartWindow}
                  onChange={setChartWindow}
                  size="sm"
                  ariaLabel="Price history window"
                />
              }
            />
            <PriceHistoryChart points={points} median={windowMedian} targetPrice={targetForChart} height={270} />
            <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-white/[0.02] px-3 py-2">
                <span className="text-dim">Window low</span>
                <p className="num mt-0.5 font-semibold text-ink">{windowLow > 0 ? formatINR(windowLow) : "—"}</p>
              </div>
              <div className="rounded-xl border border-line bg-white/[0.02] px-3 py-2">
                <span className="text-dim">Window median (dashed amber)</span>
                <p className="num mt-0.5 font-semibold text-amber">{windowMedian > 0 ? formatINR(windowMedian) : "—"}</p>
              </div>
              <div className="rounded-xl border border-line bg-white/[0.02] px-3 py-2">
                <span className="text-dim">{product.targetPrice ? "Your target (dotted mint)" : "Suggested target (dotted mint)"}</span>
                <p className="num mt-0.5 font-semibold text-mint">{formatINR(targetForChart)}</p>
              </div>
            </div>
            <p className="mt-3 text-[0.7rem] leading-relaxed text-dim">
              Price history is generated deterministically by ORBIT&apos;s demo provider over the last 180 days. Lines are
              descriptive reference levels, not forecasts. Current window range: {windowLow > 0 ? `${formatINR(windowLow)} – ${formatINR(windowHigh)}` : "no data"}.
            </p>

            <div className="mt-5 grid gap-3 border-t border-line pt-5 sm:grid-cols-3">
              {statsList.map(({ key, label, stats }) => (
                <div key={key} className="rounded-2xl border border-line bg-white/[0.015] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.68rem] font-semibold tracking-[0.14em] text-brand uppercase">{label}</span>
                    <span className="num text-[0.68rem] text-dim">{stats.observations} days</span>
                  </div>
                  {stats.hasData ? (
                    <dl className="mt-3 space-y-1.5 text-xs">
                      <StatRow label="Lowest" value={formatINR(stats.lowest)} />
                      <StatRow label="Median" value={formatINR(stats.median)} />
                      <StatRow label="Highest" value={formatINR(stats.highest)} />
                      <StatRow label="Volatility" value={`${stats.volatilityPct.toFixed(1)}%`} />
                      <StatRow
                        label="Vs. median"
                        value={`${stats.vsMedianPct > 0 ? "+" : ""}${formatPercent(stats.vsMedianPct, { decimals: 1 })}`}
                        tone={stats.vsMedianPct > 2 ? "amber" : stats.vsMedianPct < -2 ? "mint" : undefined}
                      />
                    </dl>
                  ) : (
                    <p className="mt-3 text-xs leading-relaxed text-dim">Not enough recorded observations in this window.</p>
                  )}
                </div>
              ))}
            </div>
          </Card>

          {/* Listing comparison */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title="Compare demo listings"
              subtitle="Same fictional product across simulated retailer feeds. Total cost includes delivery; the best total picks the default listing."
              icon={Store}
            />
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-[0.68rem] font-semibold tracking-[0.12em] text-dim uppercase">
                    <th className="px-2 py-2.5">Retailer (demo)</th>
                    <th className="px-2 py-2.5 text-right">Price</th>
                    <th className="px-2 py-2.5 text-right">Delivery</th>
                    <th className="px-2 py-2.5 text-right">Total</th>
                    <th className="px-2 py-2.5">Stock</th>
                    <th className="px-2 py-2.5">Pricing signal</th>
                    <th className="px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {product.listings.map((item) => {
                    const selected = item.id === listing.id;
                    const best = item.id === product.bestListing.id;
                    const profile = PROFILE_META[item.pricingProfile];
                    const fitsItem = item.totalCost <= product.budget.remainingBefore;
                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          "border-b border-line/70 transition-colors last:border-0",
                          selected ? "bg-brand/[0.055]" : "hover:bg-white/[0.02]",
                        )}
                      >
                        <td className="px-2 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-ink">{item.retailerName}</span>
                            {best ? <Badge tone="cyan">Best total</Badge> : null}
                            {selected ? <Badge tone="outline">Viewing</Badge> : null}
                          </div>
                          <span className="mt-0.5 block text-[0.68rem] text-dim">Updated {formatDateShort(item.lastUpdated.slice(0, 10))}</span>
                        </td>
                        <td className="num px-2 py-3 text-right font-semibold text-ink">{formatINR(item.price)}</td>
                        <td className="num px-2 py-3 text-right text-muted">{item.shippingCost === 0 ? "Free" : formatINR(item.shippingCost)}</td>
                        <td className="px-2 py-3 text-right">
                          <span className={cn("num font-semibold", fitsItem ? "text-mint" : "text-amber")}>{formatINR(item.totalCost)}</span>
                          <span className={cn("mt-0.5 block text-[0.66rem]", fitsItem ? "text-dim" : "text-amber/90")}>
                            {fitsItem ? "fits remaining budget" : `short by ${formatINR(item.totalCost - product.budget.remainingBefore)}`}
                          </span>
                        </td>
                        <td className="px-2 py-3">
                          {item.availability === "in_stock" ? (
                            <span className="inline-flex items-center gap-1 text-xs text-mint">
                              <CheckCircle2 className="size-3.5" /> In stock
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-dim">
                              <CircleAlert className="size-3.5" /> Out of stock
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-3">
                          <Badge tone={profile.tone}>{profile.label}</Badge>
                          <span className="mt-1 block text-[0.66rem] text-dim">
                            {item.deliveryDays}-day simulated delivery
                          </span>
                        </td>
                        <td className="px-2 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setListingId(item.id)}
                            disabled={selected}
                            className={buttonClasses(selected ? "ghost" : "secondary", "sm")}
                          >
                            {selected ? "Selected" : "View"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[0.7rem] leading-relaxed text-dim">
              Data source: demo provider · {product.listings.length} simulated listings · pricing profiles are assigned by the
              demo feed, not observed from real retailers.
            </p>
          </Card>
        </div>

        {/* RIGHT COLUMN */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pr-1 thin-scroll">
          {/* Buy box */}
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={ACTION_TONE[rec.action]}>{rec.label}</Badge>
              <span className="text-[0.68rem] text-dim">
                {rec.confidenceLabel} confidence · {rec.windowDays}-day window
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="font-display num text-4xl font-semibold text-ink">{formatINR(listing.price)}</span>
              {listing.discountPct > 0 ? (
                <>
                  <span className="num text-sm text-dim line-through">{formatINR(listing.mrp)}</span>
                  <span className="num text-sm font-semibold text-mint">{listing.discountPct}% off MRP</span>
                </>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-muted">
              on <span className="font-medium text-ink">{listing.retailerName}</span> (demo) ·{" "}
              {listing.shippingCost === 0 ? "free delivery" : `+ ${formatINR(listing.shippingCost)} delivery`} · total{" "}
              <span className="num font-semibold text-ink">{formatINR(listing.totalCost)}</span>
            </p>

            {!isBest ? (
              <InlineNote tone="info" icon={Info} className="mt-3">
                You&apos;re viewing a listing that isn&apos;t the best total. The price call below is for the best listing (
                {product.bestListing.retailerName} at {formatINR(product.bestListing.price)}).
              </InlineNote>
            ) : null}

            {/* Budget check for selected listing */}
            <div
              className={cn(
                "mt-4 rounded-2xl border p-4",
                fitsSelected ? "border-mint/25 bg-mint/[0.045]" : "border-amber/25 bg-amber/[0.055]",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                  {fitsSelected ? <ShieldCheck className="size-4 text-mint" /> : <CircleAlert className="size-4 text-amber" />}
                  {product.budget.label} budget check
                </span>
                <span className={cn("num text-xs font-semibold", fitsSelected ? "text-mint" : "text-amber")}>
                  {formatINR(product.budget.remainingBefore)} left
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {fitsSelected ? (
                  <>
                    This listing&apos;s total of <span className="num font-semibold text-ink">{formatINR(listing.totalCost)}</span>{" "}
                    fits your remaining {formatINR(product.budget.remainingBefore)} in {product.budget.label.toLowerCase()}, leaving{" "}
                    <span className="num font-semibold text-mint">{formatINR(Math.max(0, remainingAfterSelected))}</span>. No
                    savings, emergency fund or other category is touched.
                  </>
                ) : (
                  <>
                    At <span className="num font-semibold text-ink">{formatINR(listing.totalCost)}</span>, this is{" "}
                    <span className="num font-semibold text-amber">{formatINR(listing.totalCost - product.budget.remainingBefore)}</span>{" "}
                    more than the {formatINR(product.budget.remainingBefore)} left in {product.budget.label.toLowerCase()}. ORBIT
                    won&apos;t call it affordable and won&apos;t suggest dipping into savings or your emergency fund.
                  </>
                )}
              </p>
              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-[0.68rem] text-dim">
                  <span>
                    {formatINR(product.budget.spent)} spent of {formatINR(product.budget.allocated)} allocated
                  </span>
                  <span className="num">
                    {product.budget.allocated > 0 ? Math.round((product.budget.spent / product.budget.allocated) * 100) : 0}% used
                  </span>
                </div>
                <Progress
                  value={product.budget.allocated > 0 ? (product.budget.spent / product.budget.allocated) * 100 : 0}
                  color={product.budget.spent > product.budget.allocated ? "#FF7878" : "#39D5B5"}
                  label={`${product.budget.label} budget used`}
                />
              </div>
            </div>

            {/* Actions */}
            <div className="mt-4 space-y-2.5">
              {fitsSelected ? (
                listing.availability === "in_stock" ? (
                  <Button size="lg" className="w-full" onClick={() => void buyNow()} loading={busy === "buy"} disabled={busy !== null}>
                    {busy !== "buy" ? <ShoppingCart className="size-4" /> : null}
                    Record demo purchase · {formatINR(listing.totalCost)}
                  </Button>
                ) : (
                  <Button size="lg" className="w-full" disabled>
                    Out of stock on this demo listing
                  </Button>
                )
              ) : (
                <Link href="/watch" className={buttonClasses("primary", "lg", "w-full")}>
                  <PiggyBank className="size-4" /> Save for it instead
                </Link>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant={product.wishlisted ? "soft" : "secondary"}
                  onClick={() => void toggleWishlist()}
                  loading={busy === "wish"}
                  disabled={busy !== null}
                >
                  {busy !== "wish" ? product.wishlisted ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" /> : null}
                  {product.wishlisted ? "On wishlist" : "Add to wishlist"}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setAlertTarget(product.targetPrice ?? product.suggestedTarget);
                    setAlertError(null);
                    setAlertOpen(true);
                  }}
                  disabled={busy !== null}
                >
                  <BellRing className="size-4" />
                  {product.alertCount > 0 ? `Alert (${product.alertCount})` : "Set price alert"}
                </Button>
              </div>

              <Link
                href={`/demo-store/${listing.retailerId}/${listing.id}`}
                className={buttonClasses("ghost", "md", "w-full")}
              >
                <ExternalLink className="size-4" /> Open simulated store page
              </Link>
            </div>

            <p className="mt-3 text-[0.68rem] leading-relaxed text-dim">
              &ldquo;Record demo purchase&rdquo; only writes a simulated purchase to your ORBIT spending log. No order is
              placed and no payment is taken.
            </p>
          </Card>

          {/* Recommendation */}
          <Card className="p-5">
            <SectionTitle
              title="ORBIT&apos;s price call"
              icon={Sparkles}
              action={
                product.alertCount > 0 ? (
                  <Link href="/watch" className="text-xs font-semibold text-brand hover:text-cyan-200">
                    Manage alerts
                  </Link>
                ) : undefined
              }
            />
            <div
              className={cn(
                "rounded-2xl border p-4",
                rec.action === "BUY_NOW"
                  ? "border-mint/25 bg-mint/[0.05]"
                  : rec.action === "WAIT"
                    ? "border-amber/25 bg-amber/[0.05]"
                    : "border-line bg-white/[0.02]",
              )}
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                {rec.action === "BUY_NOW" ? (
                  <CheckCircle2 className="size-4 text-mint" />
                ) : rec.action === "WAIT" ? (
                  <CircleAlert className="size-4 text-amber" />
                ) : (
                  <Info className="size-4 text-brand" />
                )}
                {rec.label}
                <span className="ml-auto text-[0.68rem] font-normal text-dim">{rec.confidenceLabel} confidence</span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">{rec.summary}</p>
              <ul className="mt-3 space-y-1.5 border-t border-line/80 pt-3">
                {rec.reasons.map((reason, index) => (
                  <li key={index} className="flex items-start gap-2 text-xs leading-relaxed text-muted">
                    <span className="mt-[7px] size-1 shrink-0 rounded-full bg-brand/70" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-3 text-[0.68rem] leading-relaxed text-dim">
              Rule-based on {rec.observations} recorded observation{rec.observations === 1 ? "" : "s"} in the last {rec.windowDays}{" "}
              days. Last observed {formatDateShort(rec.lastUpdated.slice(0, 10))}. Simulated data; no future price is predicted.
            </p>
          </Card>

          {/* Wishlist plan */}
          {product.wishlisted && product.wishlistId ? (
            <Card className="p-5">
              <SectionTitle title="Wishlist plan" subtitle="What you've set aside and the price you want to pay." icon={PiggyBank} />
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="wl-target" className="mb-1.5 block text-[0.76rem] font-medium text-muted">
                      Target price
                    </label>
                    <RupeeInput id="wl-target" value={wlTarget} onChange={setWlTarget} ariaLabel="Wishlist target price" />
                  </div>
                  <div>
                    <label htmlFor="wl-saved" className="mb-1.5 block text-[0.76rem] font-medium text-muted">
                      Saved so far
                    </label>
                    <RupeeInput id="wl-saved" value={wlSaved} onChange={setWlSaved} ariaLabel="Amount saved toward this item" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Priority" htmlFor="wl-priority">
                    <Select id="wl-priority" value={wlPriority} onChange={(event) => setWlPriority(event.target.value as typeof wlPriority)}>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </Select>
                  </Field>
                  <Field label="Desired by" htmlFor="wl-date" optional>
                    <Input id="wl-date" type="date" value={wlDate} onChange={(event) => setWlDate(event.target.value)} />
                  </Field>
                </div>

                <WishlistPreview cost={listing.totalCost} saved={wlSaved} date={wlDate} target={wlTarget} />

                <Button className="w-full" onClick={() => void saveWishlistPlan()} loading={busy === "wish-edit"} disabled={busy !== null}>
                  {busy !== "wish-edit" ? <Check className="size-4" /> : null}
                  Save wishlist plan
                </Button>
                <Link href="/watch" className={buttonClasses("ghost", "sm", "w-full")}>
                  <CalendarDays className="size-3.5" /> Open Price Watch planner
                </Link>
              </div>
            </Card>
          ) : (
            <Card className="p-5">
              <SectionTitle title="Not in your budget yet?" icon={Tag} />
              <p className="text-xs leading-relaxed text-muted">
                Add this to your wishlist to set a target price, track what you&apos;ve saved, and turn it into a monthly savings
                goal. ORBIT compares the target against your remaining category budget instead of suggesting credit or savings
                withdrawals.
              </p>
              <p className="mt-3 flex items-start gap-2 text-[0.7rem] leading-relaxed text-dim">
                <Landmark className="mt-0.5 size-3.5 shrink-0 text-amber" aria-hidden />
                Using this listing on {listing.retailerName} ({listing.retailerId}) · {listing.retailerProductId} · demo data
              </p>
            </Card>
          )}
        </aside>
      </div>

      <DemoBanner
        text="This product, its reviews, attributes, retailers and full price history are fictional demo data generated for the ORBIT MVP. No live retailer offer is shown, scraped or implied."
      />

      {/* Alert modal */}
      <Modal
        open={alertOpen}
        onClose={() => {
          if (!alertSaving) setAlertOpen(false);
        }}
        title="Set a price alert"
        description={`Watching ${listing.retailerName} (demo) at ${formatINR(listing.price)} today.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAlertOpen(false)} disabled={alertSaving}>
              Cancel
            </Button>
            <Button onClick={() => void saveAlert()} loading={alertSaving}>
              {!alertSaving ? <BellRing className="size-4" /> : null}
              {product.alertCount > 0 ? "Update alert" : "Turn on alert"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="detail-alert-target" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
              Notify me when the recorded price is at or below
            </label>
            <RupeeInput
              id="detail-alert-target"
              value={alertTarget}
              onChange={setAlertTarget}
              ariaLabel="Alert target price in rupees"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { label: "90-day low", value: listing.stats["90"].lowest },
                { label: "Suggested", value: product.suggestedTarget },
                { label: "10% below today", value: Math.round(listing.price * 0.9) },
              ]
                .filter((item) => item.value > 0)
                .map((item) => (
                  <Chip
                    key={item.label}
                    active={Math.round(alertTarget) === Math.round(item.value)}
                    onClick={() => setAlertTarget(Math.round(item.value))}
                  >
                    {item.label} · {formatINR(item.value)}
                  </Chip>
                ))}
            </div>
          </div>
          <InlineNote tone="info" icon={Info}>
            Alerts are evaluated against the simulated demo feed when prices refresh (or right now when you save). Repeated checks
            won&apos;t create duplicate notifications. Alerts for this listing: {product.alertCount}.
          </InlineNote>
          {alertError ? (
            <p role="alert" className="text-xs text-coral">
              {alertError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

function StatRow({ label, value, tone }: { label: string; value: string; tone?: "mint" | "amber" }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-dim">{label}</dt>
      <dd className={cn("num font-semibold", tone === "mint" ? "text-mint" : tone === "amber" ? "text-amber" : "text-ink")}>{value}</dd>
    </div>
  );
}

function WishlistPreview({
  cost,
  saved,
  date,
  target,
}: {
  cost: number;
  saved: number;
  date: string;
  target: number;
}) {
  const remaining = Math.max(0, cost - saved);
  const progress = cost > 0 ? Math.min(100, Math.round((saved / cost) * 100)) : 0;
  let monthly: number | null = null;
  let monthsLeft: number | null = null;
  if (remaining > 0 && date) {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const end = new Date(`${date}T00:00:00`);
    if (!Number.isNaN(end.getTime()) && end >= start) {
      const diffDays = Math.ceil((end.getTime() - start.getTime()) / 86_400_000);
      monthsLeft = Math.max(1, Math.round(diffDays / 30));
      monthly = Math.ceil(remaining / monthsLeft);
    }
  }
  return (
    <div className="rounded-2xl border border-line bg-white/[0.02] p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">
          Saved <span className="num font-semibold text-ink">{formatINR(saved)}</span> of {formatINR(cost)}
        </span>
        <span className="num font-semibold text-brand">{progress}%</span>
      </div>
      <Progress value={progress} className="mt-2 h-1.5" label="Wishlist savings progress" />
      <p className="mt-2 text-[0.72rem] leading-relaxed text-muted">
        {remaining === 0
          ? "You've set aside enough to cover this listing. Buy only if it's within this month's category budget."
          : monthly !== null
            ? `To cover the remaining ${formatINR(remaining)} by ${formatDateShort(date)} (about ${monthsLeft} month${monthsLeft === 1 ? "" : "s"}), set aside roughly ${formatINR(monthly)} a month.`
            : `${formatINR(remaining)} still to set aside. Add a desired-by date to see a monthly amount.`}
        {target > 0 && target < cost
          ? ` You're also waiting for a price of ${formatINR(target)} or lower — that would reduce the gap by ${formatINR(Math.max(0, cost - target))}.`
          : ""}
      </p>
    </div>
  );
}
