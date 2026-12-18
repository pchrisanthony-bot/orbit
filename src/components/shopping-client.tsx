"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BellRing,
  Bookmark,
  BookmarkCheck,
  Check,
  CircleAlert,
  Filter,
  FlaskConical,
  Heart,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { SafeImage } from "@/components/safe-image";
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  Chip,
  DemoBanner,
  EmptyState,
  Field,
  InlineNote,
  Input,
  Modal,
  RupeeInput,
  SectionTitle,
  Select,
  type BadgeTone,
} from "@/components/ui";
import { useToast } from "@/components/toast";
import { api } from "@/lib/client/api";
import type { ProductView, ShoppingPreferences } from "@/lib/catalog/types";
import type { PriceAction } from "@/lib/intelligence/recommendation";
import { PRODUCT_CATEGORIES, DEMO_RETAILERS } from "@/lib/constants";
import { cn, formatINR } from "@/lib/format";

const ACTION_TONE: Record<PriceAction, BadgeTone> = {
  BUY_NOW: "mint",
  WAIT: "amber",
  TRACK_PRICE: "cyan",
  INSUFFICIENT_DATA: "neutral",
};

type FitTab = "all" | "fits" | "over";
type SortKey = "recommended" | "price-asc" | "price-desc" | "rating" | "trend";

interface Filters {
  query: string;
  category: string;
  retailer: string;
  brand: string;
  minPrice: string;
  maxPrice: string;
  minRating: string;
  condition: "any" | "new" | "refurbished";
  gender: "any" | "men" | "women" | "unisex";
}

const EMPTY_FILTERS: Filters = {
  query: "",
  category: "all",
  retailer: "all",
  brand: "all",
  minPrice: "",
  maxPrice: "",
  minRating: "any",
  condition: "any",
  gender: "any",
};

function filtersFromPreferences(prefs: ShoppingPreferences | null): Filters {
  if (!prefs) return { ...EMPTY_FILTERS };
  return {
    ...EMPTY_FILTERS,
    category: prefs.categories.length === 1 ? prefs.categories[0] : "all",
    brand: prefs.brands.length === 1 ? prefs.brands[0] : "all",
    retailer: prefs.retailers.length === 1 ? prefs.retailers[0] : "all",
    minPrice: prefs.minPrice !== null ? String(prefs.minPrice) : "",
    maxPrice: prefs.maxPrice !== null ? String(prefs.maxPrice) : "",
    minRating: prefs.minRating !== null ? String(prefs.minRating) : "any",
    condition: prefs.condition,
    gender: prefs.gender === "unisex" ? "any" : prefs.gender,
  };
}

const TREND_META: Record<string, { icon: typeof TrendingUp; className: string }> = {
  Rising: { icon: TrendingUp, className: "text-coral" },
  Cooling: { icon: TrendingDown, className: "text-mint" },
  Steady: { icon: SlidersHorizontal, className: "text-brand" },
};

export function ShoppingClient({
  products,
  preferences,
}: {
  products: ProductView[];
  preferences: ShoppingPreferences;
}) {
  const router = useRouter();
  const toast = useToast();

  const [fitTab, setFitTab] = useState<FitTab>("all");
  const [sort, setSort] = useState<SortKey>("recommended");
  const [filters, setFilters] = useState<Filters>(() => filtersFromPreferences(preferences));
  const [showFilters, setShowFilters] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [alertProduct, setAlertProduct] = useState<ProductView | null>(null);
  const [alertTarget, setAlertTarget] = useState(0);
  const [alertListingId, setAlertListingId] = useState("");
  const [alertError, setAlertError] = useState<string | null>(null);
  const [alertSaving, setAlertSaving] = useState(false);

  // Clear stale error when the product list refreshes from the server.
  useEffect(() => {
    setAlertError(null);
  }, [products]);

  const brands = useMemo(() => Array.from(new Set(products.map((product) => product.brand))).sort(), [products]);
  const categoriesInUse = useMemo(() => {
    const used = new Set(products.map((product) => product.category));
    return PRODUCT_CATEGORIES.filter((category) => used.has(category.key));
  }, [products]);

  const fitCounts = useMemo(
    () => ({
      all: products.length,
      fits: products.filter((product) => product.budget.fits).length,
      over: products.filter((product) => !product.budget.fits).length,
    }),
    [products],
  );

  const filtered = useMemo(() => {
    const query = filters.query.trim().toLowerCase();
    const minPrice = filters.minPrice === "" ? null : Number(filters.minPrice);
    const maxPrice = filters.maxPrice === "" ? null : Number(filters.maxPrice);
    const minRating = filters.minRating === "any" ? null : Number(filters.minRating);

    const list = products.filter((product) => {
      if (fitTab === "fits" && !product.budget.fits) return false;
      if (fitTab === "over" && product.budget.fits) return false;
      if (query) {
        const haystack = `${product.name} ${product.brand} ${product.categoryLabel} ${product.description} ${product.tags.join(" ")}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (filters.category !== "all" && product.category !== filters.category) return false;
      if (filters.brand !== "all" && product.brand !== filters.brand) return false;
      if (filters.retailer !== "all" && !product.listings.some((listing) => listing.retailerId === filters.retailer)) return false;
      if (minPrice !== null && Number.isFinite(minPrice) && product.totalCost < minPrice) return false;
      if (maxPrice !== null && Number.isFinite(maxPrice) && product.totalCost > maxPrice) return false;
      if (minRating !== null && Number.isFinite(minRating) && product.rating < minRating) return false;
      if (filters.condition !== "any" && product.condition !== filters.condition) return false;
      if (
        filters.gender !== "any" &&
        product.gender !== filters.gender &&
        product.gender !== "unisex"
      )
        return false;
      return true;
    });

    const sorted = [...list];
    switch (sort) {
      case "price-asc":
        sorted.sort((a, b) => a.totalCost - b.totalCost);
        break;
      case "price-desc":
        sorted.sort((a, b) => b.totalCost - a.totalCost);
        break;
      case "rating":
        sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      case "trend":
        sorted.sort((a, b) => b.trend.score - a.trend.score);
        break;
      default:
        sorted.sort((a, b) => b.rankScore - a.rankScore);
    }
    return sorted;
  }, [products, fitTab, filters, sort]);

  const trends = useMemo(() => {
    const byCategory = new Map<string, ProductView>();
    for (const product of [...products].sort((a, b) => b.trend.score - a.trend.score)) {
      if (!byCategory.has(product.trend.category)) byCategory.set(product.trend.category, product);
    }
    return Array.from(byCategory.values()).slice(0, 4);
  }, [products]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.query.trim()) count += 1;
    if (filters.category !== "all") count += 1;
    if (filters.retailer !== "all") count += 1;
    if (filters.brand !== "all") count += 1;
    if (filters.minPrice !== "") count += 1;
    if (filters.maxPrice !== "") count += 1;
    if (filters.minRating !== "any") count += 1;
    if (filters.condition !== "any") count += 1;
    if (filters.gender !== "any") count += 1;
    return count;
  }, [filters]);

  function patchFilters(patch: Partial<Filters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function resetFilters() {
    setFilters({ ...EMPTY_FILTERS });
    setFitTab("all");
    setSort("recommended");
  }

  async function toggleWishlist(product: ProductView) {
    if (busyKey) return;
    const key = `wish:${product.id}`;
    setBusyKey(key);
    if (product.wishlisted && product.wishlistId) {
      const result = await api(`/api/wishlist/${product.wishlistId}`, { method: "DELETE" });
      setBusyKey(null);
      if (!result.ok) {
        toast.push({ title: "Couldn't update wishlist", description: result.error, tone: "error" });
        return;
      }
      toast.push({ title: "Removed from wishlist", description: `${product.name} is no longer being saved toward.`, tone: "info" });
    } else {
      const result = await api("/api/wishlist", {
        method: "POST",
        body: {
          productId: product.id,
          listingId: product.bestListing.id,
          targetPrice: product.targetPrice ?? product.suggestedTarget,
          priority: "medium",
        },
      });
      setBusyKey(null);
      if (!result.ok) {
        toast.push({ title: "Couldn't save to wishlist", description: result.error, tone: "error" });
        return;
      }
      toast.push({
        title: "Saved to wishlist",
        description: product.budget.fits
          ? `${product.name} was added. Set a target price to watch it.`
          : `${product.name} doesn't fit this month's budget — use Price Watch to plan when to buy it.`,
        tone: "success",
      });
    }
    router.refresh();
  }

  async function buyNow(product: ProductView) {
    if (busyKey) return;
    const key = `buy:${product.id}`;
    setBusyKey(key);
    const result = await api<{ message?: string }>("/api/purchases", {
      method: "POST",
      body: { productId: product.id, listingId: product.bestListing.id },
    });
    setBusyKey(null);
    if (!result.ok) {
      toast.push({
        title: "Purchase not recorded",
        description: result.error,
        tone: "error",
      });
      router.refresh();
      return;
    }
    toast.push({
      title: `Bought ${product.name}`,
      description: `${formatINR(product.totalCost)} recorded in ${product.budget.label}. ${formatINR(Math.max(0, product.budget.remainingAfter))} left in that budget.`,
      tone: "success",
    });
    router.refresh();
  }

  function openAlert(product: ProductView) {
    const existing = product.targetPrice ?? product.suggestedTarget;
    setAlertProduct(product);
    setAlertTarget(Math.max(1, Math.round(existing)));
    setAlertListingId(product.bestListing.id);
    setAlertError(null);
  }

  async function saveAlert() {
    if (!alertProduct || alertSaving) return;
    if (alertTarget <= 0) {
      setAlertError("Set a target price above zero.");
      return;
    }
    setAlertSaving(true);
    setAlertError(null);
    const result = await api<{ fired?: boolean; notificationsCreated?: number; suppressed?: number }>("/api/alerts", {
      method: "POST",
      body: { productId: alertProduct.id, listingId: alertListingId, targetPrice: alertTarget },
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
        ? `The current price is at or below ${formatINR(alertTarget)}. Check Notifications — repeated checks won't duplicate it.`
        : `ORBIT will flag ${alertProduct.name} when the demo feed records a price at or below ${formatINR(alertTarget)}.`,
      tone: "success",
    });
    setAlertProduct(null);
    router.refresh();
  }

  return (
    <div className="space-y-7">
      <DemoBanner
        text="Every product, retailer, price and trend signal below is simulated for this demo. ORBIT does not scrape or query live retailer sites."
      />

      {/* Trend radar */}
      {trends.length > 0 ? (
        <section>
          <SectionTitle
            title="Trend radar"
            subtitle="Simulated category signals from the demo feed. They shape ranking, not prices you can actually buy at."
            icon={Sparkles}
            action={<Badge tone="amber" icon={FlaskConical}>Simulated trends</Badge>}
          />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {trends.map((product) => {
              const meta = TREND_META[product.trend.label] ?? TREND_META.Steady;
              const Icon = meta.icon;
              return (
                <Card key={`${product.trend.category}-${product.id}`} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.68rem] font-semibold tracking-[0.14em] text-dim uppercase">
                      {product.trend.category}
                    </span>
                    <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", meta.className)}>
                      <Icon className="size-3.5" aria-hidden />
                      {product.trend.label}
                    </span>
                  </div>
                  <p className="num mt-2 text-sm font-semibold text-ink">
                    {product.trend.changePct > 0 ? "+" : ""}
                    {product.trend.changePct.toFixed(1)}%
                    <span className="ml-1.5 text-[0.68rem] font-normal text-dim">simulated 30-day trend</span>
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{product.trend.note}</p>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Controls */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Chip active={fitTab === "all"} onClick={() => setFitTab("all")}>
              All products <span className="num opacity-70">{fitCounts.all}</span>
            </Chip>
            <Chip active={fitTab === "fits"} onClick={() => setFitTab("fits")}>
              Fits my budget <span className="num opacity-70">{fitCounts.fits}</span>
            </Chip>
            <Chip active={fitTab === "over"} onClick={() => setFitTab("over")}>
              Save for it <span className="num opacity-70">{fitCounts.over}</span>
            </Chip>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-dim" aria-hidden />
              <Input
                value={filters.query}
                onChange={(event) => patchFilters({ query: event.target.value })}
                placeholder="Search products, brands, tags…"
                className="pl-9"
                aria-label="Search products"
              />
              {filters.query ? (
                <button
                  type="button"
                  onClick={() => patchFilters({ query: "" })}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-dim hover:text-ink"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
            <Button variant={showFilters ? "soft" : "secondary"} onClick={() => setShowFilters((value) => !value)} className="shrink-0">
              <Filter className="size-4" />
              Filters
              {activeFilterCount > 0 ? (
                <span className="num rounded-full bg-brand/20 px-1.5 py-0.5 text-[0.65rem] font-bold text-brand">{activeFilterCount}</span>
              ) : null}
            </Button>
            <Select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} aria-label="Sort products" className="sm:w-48">
              <option value="recommended">Sort: Recommended</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="rating">Highest rated</option>
              <option value="trend">Strongest trend signal</option>
            </Select>
          </div>
        </div>

        {showFilters ? (
          <Card className="anim-fade-up p-4 sm:p-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Product category" htmlFor="f-category">
                <Select id="f-category" value={filters.category} onChange={(event) => patchFilters({ category: event.target.value })}>
                  <option value="all">Any category</option>
                  {categoriesInUse.map((category) => (
                    <option key={category.key} value={category.key}>
                      {category.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Retailer (demo)" htmlFor="f-retailer">
                <Select id="f-retailer" value={filters.retailer} onChange={(event) => patchFilters({ retailer: event.target.value })}>
                  <option value="all">Any demo retailer</option>
                  {DEMO_RETAILERS.map((retailer) => (
                    <option key={retailer.id} value={retailer.id}>
                      {retailer.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Brand" htmlFor="f-brand">
                <Select id="f-brand" value={filters.brand} onChange={(event) => patchFilters({ brand: event.target.value })}>
                  <option value="all">Any brand</option>
                  {brands.map((brand) => (
                    <option key={brand} value={brand}>
                      {brand}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Minimum rating" htmlFor="f-rating">
                <Select id="f-rating" value={filters.minRating} onChange={(event) => patchFilters({ minRating: event.target.value })}>
                  <option value="any">Any rating</option>
                  <option value="4.5">4.5★ and above</option>
                  <option value="4">4.0★ and above</option>
                  <option value="3.5">3.5★ and above</option>
                </Select>
              </Field>
              <Field label="Total price from" htmlFor="f-min">
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-dim">₹</span>
                  <Input
                    id="f-min"
                    inputMode="numeric"
                    className="pl-7"
                    placeholder="Min"
                    value={filters.minPrice}
                    onChange={(event) => patchFilters({ minPrice: event.target.value.replace(/[^\d]/g, "").slice(0, 8) })}
                  />
                </div>
              </Field>
              <Field label="Total price up to" htmlFor="f-max">
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-dim">₹</span>
                  <Input
                    id="f-max"
                    inputMode="numeric"
                    className="pl-7"
                    placeholder="Max"
                    value={filters.maxPrice}
                    onChange={(event) => patchFilters({ maxPrice: event.target.value.replace(/[^\d]/g, "").slice(0, 8) })}
                  />
                </div>
              </Field>
              <Field label="Condition" htmlFor="f-condition">
                <Select
                  id="f-condition"
                  value={filters.condition}
                  onChange={(event) => patchFilters({ condition: event.target.value as Filters["condition"] })}
                >
                  <option value="any">New or refurbished</option>
                  <option value="new">New only</option>
                  <option value="refurbished">Refurbished only</option>
                </Select>
              </Field>
              <Field label="Fit for" htmlFor="f-gender">
                <Select id="f-gender" value={filters.gender} onChange={(event) => patchFilters({ gender: event.target.value as Filters["gender"] })}>
                  <option value="any">Anyone</option>
                  <option value="men">Men</option>
                  <option value="women">Women</option>
                </Select>
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <p className="text-xs text-muted">
                Showing <span className="num font-semibold text-ink">{filtered.length}</span> of {products.length} demo products
                {activeFilterCount > 0 ? ` · ${activeFilterCount} filter${activeFilterCount === 1 ? "" : "s"} active` : ""}
              </p>
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="size-3.5" /> Reset filters
              </Button>
            </div>
          </Card>
        ) : null}
      </section>

      {/* Results */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No products match these filters"
          body="Try widening your price range, switching to all categories, or resetting filters. The catalogue is a finite fictional demo set."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              <RotateCcw className="size-4" /> Reset filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((product) => {
            const wishBusy = busyKey === `wish:${product.id}`;
            const buyBusy = busyKey === `buy:${product.id}`;
            const otherBusy = busyKey !== null && !wishBusy && !buyBusy;
            return (
              <Card key={product.id} hover className="flex flex-col overflow-hidden">
                <Link href={`/shopping/${product.id}`} className="group relative block h-44 overflow-hidden bg-navy-950/60">
                  <SafeImage
                    src={product.imageUrl}
                    alt={product.name}
                    label={product.brand}
                    className="transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <Badge tone={product.budget.fits ? "mint" : "amber"} className="shadow-sm">
                      {product.budget.fits ? <Check className="size-3" /> : <CircleAlert className="size-3" />}
                      {product.budget.fits ? "Fits this month" : "Doesn't fit yet"}
                    </Badge>
                  </div>
                  <div className="absolute top-3 right-3">
                    <Badge tone={ACTION_TONE[product.recommendation.action]} className="bg-navy-950/85 shadow-sm backdrop-blur">
                      {product.recommendation.label}
                    </Badge>
                  </div>
                  {product.condition === "refurbished" ? (
                    <span className="absolute bottom-3 left-3 rounded-full bg-violet/85 px-2.5 py-0.5 text-[0.62rem] font-bold tracking-wide text-white uppercase">
                      Refurbished
                    </span>
                  ) : null}
                </Link>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[0.68rem] font-semibold tracking-[0.14em] text-dim uppercase">
                      {product.brand} · {product.categoryLabel}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted">
                      <Star className="size-3.5 fill-amber text-amber" aria-hidden />
                      <span className="num font-semibold text-ink">{product.rating.toFixed(1)}</span>
                    </span>
                  </div>

                  <Link href={`/shopping/${product.id}`} className="mt-1 block">
                    <h3 className="font-display line-clamp-2 text-base leading-snug font-semibold text-ink transition-colors hover:text-brand">
                      {product.name}
                    </h3>
                  </Link>

                  <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="font-display num text-2xl font-semibold text-ink">{formatINR(product.currentPrice)}</span>
                    {product.bestListing.discountPct > 0 ? (
                      <>
                        <span className="num text-xs text-dim line-through">{formatINR(product.bestListing.mrp)}</span>
                        <span className="num text-xs font-semibold text-mint">{product.bestListing.discountPct}% off MRP</span>
                      </>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[0.7rem] text-dim">
                    on {product.bestListing.retailerName} (demo) ·{" "}
                    {product.bestListing.shippingCost === 0
                      ? "free delivery"
                      : `+ ${formatINR(product.bestListing.shippingCost)} delivery`}{" "}
                    · total <span className="num font-medium text-muted">{formatINR(product.totalCost)}</span>
                  </p>

                  <div className="mt-3 rounded-xl border border-line bg-white/[0.02] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-[0.7rem]">
                      <span className="font-semibold tracking-wide text-muted uppercase">{product.budget.label} budget</span>
                      <span
                        className={cn(
                          "num font-semibold",
                          product.budget.fits ? "text-mint" : "text-amber",
                        )}
                      >
                        {product.budget.fits
                          ? `${formatINR(product.budget.remainingAfter)} left after`
                          : `${formatINR(product.budget.shortfall)} short`}
                      </span>
                    </div>
                    <p className="mt-1 text-[0.7rem] leading-relaxed text-dim">
                      {product.budget.fits
                        ? `Fits your ${formatINR(product.budget.remainingBefore)} remaining budget — no savings or emergency fund needed.`
                        : `Costs ${formatINR(product.totalCost)} vs ${formatINR(product.budget.remainingBefore)} remaining. ORBIT won't suggest dipping into savings.`}
                    </p>
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted">
                    {product.recommendation.reasons[0] ?? product.recommendation.summary}
                  </p>

                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
                    {product.budget.fits ? (
                      <Button
                        size="sm"
                        onClick={() => void buyNow(product)}
                        loading={buyBusy}
                        disabled={busyKey !== null}
                        title={`Record a demo purchase of ${formatINR(product.totalCost)}`}
                      >
                        {!buyBusy ? <ShoppingCart className="size-3.5" /> : null}
                        Buy now
                      </Button>
                    ) : (
                      <Link href="/watch" className={buttonClasses("soft", "sm")}>
                        <BellRing className="size-3.5" /> Plan to buy
                      </Link>
                    )}
                    <Button
                      variant={product.wishlisted ? "soft" : "secondary"}
                      size="sm"
                      onClick={() => void toggleWishlist(product)}
                      loading={wishBusy}
                      disabled={busyKey !== null}
                      aria-pressed={product.wishlisted}
                    >
                      {!wishBusy ? (
                        product.wishlisted ? (
                          <BookmarkCheck className="size-3.5" />
                        ) : (
                          <Bookmark className="size-3.5" />
                        )
                      ) : null}
                      {product.wishlisted ? "Saved" : "Wishlist"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => openAlert(product)} disabled={otherBusy}>
                      <BellRing className="size-3.5" />
                      {product.alertCount > 0 ? `Alert (${product.alertCount})` : "Set alert"}
                    </Button>
                    <Link
                      href={`/shopping/${product.id}`}
                      className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-brand transition-colors hover:text-cyan-200"
                    >
                      Details <ArrowUpRight className="size-3.5" />
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <InlineNote tone="neutral" icon={Heart}>
        <span className="font-medium text-ink">How ORBIT decides what fits:</span> only the remaining money in that product&apos;s
        category budget counts. Your planned savings, EMIs, essentials and emergency fund are never treated as spendable. A{" "}
        <span className="font-medium text-ink">Buy now</span> label needs both a good observed price and budget room.
      </InlineNote>

      {/* Alert modal */}
      <Modal
        open={alertProduct !== null}
        onClose={() => {
          if (!alertSaving) setAlertProduct(null);
        }}
        title="Set a price alert"
        description={
          alertProduct
            ? `ORBIT will check this demo listing when prices refresh and notify you when it records a price at or below your target.`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAlertProduct(null)} disabled={alertSaving}>
              Cancel
            </Button>
            <Button onClick={() => void saveAlert()} loading={alertSaving} disabled={alertSaving}>
              {!alertSaving ? <BellRing className="size-4" /> : null}
              {alertProduct?.alertCount ? "Update alert" : "Turn on alert"}
            </Button>
          </>
        }
      >
        {alertProduct ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-white/[0.02] p-3">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-navy-950/60">
                <SafeImage src={alertProduct.imageUrl} alt={alertProduct.name} label={alertProduct.brand} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{alertProduct.name}</p>
                <p className="mt-0.5 text-xs text-muted">
                  Current demo price <span className="num font-semibold text-ink">{formatINR(alertProduct.currentPrice)}</span> · 90-day low{" "}
                  {alertProduct.bestListing.stats["90"].hasData ? formatINR(alertProduct.bestListing.stats["90"].lowest) : "—"}
                </p>
              </div>
            </div>

            <Field
              label="Watch which listing?"
              htmlFor="alert-listing"
              hint="Each listing on a product tracks its own simulated price."
            >
              <Select id="alert-listing" value={alertListingId} onChange={(event) => setAlertListingId(event.target.value)}>
                {alertProduct.listings.map((listing) => (
                  <option key={listing.id} value={listing.id}>
                    {listing.retailerName} (demo) — {formatINR(listing.price)} + {listing.shippingCost === 0 ? "free delivery" : `${formatINR(listing.shippingCost)} delivery`}
                    {listing.availability === "out_of_stock" ? " · out of stock" : ""}
                  </option>
                ))}
              </Select>
            </Field>

            <div>
              <label htmlFor="alert-target" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
                Target price
              </label>
              <RupeeInput id="alert-target" value={alertTarget} onChange={setAlertTarget} ariaLabel="Target price in rupees" />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  { label: "90-day low", value: alertProduct.bestListing.stats["90"].lowest },
                  { label: "Suggested target", value: alertProduct.suggestedTarget },
                  { label: "10% below today", value: Math.max(1, Math.round(alertProduct.currentPrice * 0.9)) },
                ]
                  .filter((item) => item.value > 0)
                  .map((item) => (
                    <Chip key={item.label} active={Math.round(alertTarget) === Math.round(item.value)} onClick={() => setAlertTarget(Math.round(item.value))}>
                      {item.label} · {formatINR(item.value)}
                    </Chip>
                  ))}
              </div>
            </div>

            {alertTarget >= alertProduct.currentPrice && alertProduct.listings.find((l) => l.id === alertListingId)?.availability === "in_stock" ? (
              <InlineNote tone="warning" icon={CircleAlert}>
                Your target is at or above the current demo price. ORBIT evaluates immediately, so this alert may notify right away.
              </InlineNote>
            ) : null}

            {alertError ? (
              <p role="alert" className="text-xs text-coral">
                {alertError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
