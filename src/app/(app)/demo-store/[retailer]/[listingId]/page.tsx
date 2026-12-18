import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  FlaskConical,
  Heart,
  Info,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Truck,
} from "lucide-react";
import { SafeImage } from "@/components/safe-image";
import { buttonClasses } from "@/components/button-classes";
import { Badge, Card, DemoBanner, InlineNote } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { DEMO_RETAILER_BY_ID, type DemoRetailerId } from "@/lib/constants";
import { getDb } from "@/lib/db/client";
import { formatDateShort, formatINR } from "@/lib/format";
import { getProductView } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ retailer: string; listingId: string }>;
}): Promise<Metadata> {
  const { retailer, listingId } = await params;
  const meta = DEMO_RETAILER_BY_ID[retailer as DemoRetailerId];
  if (!meta) return { title: "Simulated store" };
  const row = getDb()
    .prepare("SELECT p.name AS product_name FROM retailer_listings l JOIN products p ON p.id = l.product_id WHERE l.id = ? AND l.retailer_id = ?")
    .get(listingId, retailer) as { product_name: string } | undefined;
  return { title: row ? `${row.product_name} · ${meta.name} (simulated)` : `${meta.name} (simulated)` };
}

export default async function DemoStorePage({
  params,
}: {
  params: Promise<{ retailer: string; listingId: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { retailer, listingId } = await params;
  const retailerMeta = DEMO_RETAILER_BY_ID[retailer as DemoRetailerId];
  if (!retailerMeta) notFound();

  const row = getDb()
    .prepare("SELECT product_id FROM retailer_listings WHERE id = ? AND retailer_id = ?")
    .get(listingId, retailer) as { product_id: string } | undefined;
  if (!row) notFound();

  const { product, context } = getProductView(user.id, row.product_id, { includeHistory: false });
  if (!context) redirect("/onboarding");
  if (!product) notFound();
  const listing = product.listings.find((item) => item.id === listingId && item.retailerId === retailer);
  if (!listing) notFound();

  const fits = listing.totalCost <= product.budget.remainingBefore;
  const inStock = listing.availability === "in_stock";
  const related = product.listings.filter((item) => item.id !== listing.id);
  const isBest = listing.id === product.bestListing.id;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/shopping/${product.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-ink">
          <ArrowLeft className="size-4" /> Back to ORBIT product page
        </Link>
        <DemoBanner compact />
      </div>

      {/* Simulated storefront chrome */}
      <Card className="overflow-hidden">
        <div
          className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-6"
          style={{ background: `linear-gradient(110deg, ${retailerMeta.color}22, rgba(11,18,32,0.2) 55%)` }}
        >
          <span className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl border border-white/10 bg-navy-950/70" style={{ color: retailerMeta.color }}>
              <Store className="size-4.5" aria-hidden />
            </span>
            <span>
              <span className="font-display block text-base leading-tight font-semibold text-ink">{retailerMeta.name}</span>
              <span className="block text-[0.62rem] font-semibold tracking-[0.14em] text-amber uppercase">Simulated storefront · demo</span>
            </span>
          </span>
          <span className="ml-auto hidden items-center gap-2 rounded-xl border border-line bg-navy-950/50 px-3 py-2 text-xs text-dim sm:flex">
            <Search className="size-3.5" aria-hidden /> Search this fictional store…
          </span>
          <span className="flex size-9 items-center justify-center rounded-xl border border-line bg-navy-950/50 text-muted sm:hidden" aria-hidden>
            <Menu className="size-4" />
          </span>
        </div>

        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Product area */}
          <div className="space-y-5 p-5 sm:p-6">
            <div className="grid gap-5 sm:grid-cols-[minmax(0,240px)_1fr]">
              <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-navy-950/60">
                <SafeImage src={product.imageUrl} alt={product.name} label={product.brand} />
                <span className="absolute bottom-2.5 left-2.5 rounded-full bg-navy-950/85 px-2.5 py-0.5 text-[0.6rem] font-semibold tracking-wide text-amber uppercase">
                  Simulated image
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[0.66rem] font-semibold tracking-[0.16em] text-dim uppercase">
                  {product.brand} · {product.categoryLabel}
                </p>
                <h1 className="font-display mt-1 text-2xl leading-tight font-semibold text-ink">{product.name}</h1>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Star className="size-3.5 fill-amber text-amber" aria-hidden />
                    <span className="num font-semibold text-ink">{product.rating.toFixed(1)}</span> ({product.reviewCount.toLocaleString("en-IN")} fake reviews)
                  </span>
                  <span>·</span>
                  <span className="font-mono text-[0.66rem]">SKU {listing.retailerProductId}</span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-muted">{product.description}</p>
                <ul className="mt-4 space-y-1.5 text-xs text-muted">
                  <li className="flex items-center gap-2">
                    {inStock ? <CheckCircle2 className="size-3.5 text-mint" aria-hidden /> : <CircleAlert className="size-3.5 text-amber" aria-hidden />}
                    {inStock ? "In stock on this simulated listing" : "Out of stock on this simulated listing"}
                  </li>
                  <li className="flex items-center gap-2">
                    <Truck className="size-3.5 text-brand" aria-hidden /> {listing.deliveryDays}-day simulated delivery ·{" "}
                    {listing.shippingCost === 0 ? "free simulated delivery" : `${formatINR(listing.shippingCost)} simulated delivery`}
                  </li>
                  <li className="flex items-center gap-2">
                    <Package className="size-3.5 text-violet" aria-hidden /> {product.condition === "refurbished" ? "Refurbished (demo)" : "New (demo)"} ·{" "}
                    {product.gender === "unisex" ? "Unisex" : product.gender === "men" ? "Men" : "Women"}
                  </li>
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-amber/20 bg-amber/[0.045] p-4 text-xs leading-relaxed text-muted">
              <p className="flex items-center gap-2 font-semibold text-amber">
                <FlaskConical className="size-4" aria-hidden /> This is not {retailerMeta.name.replace(/ Demo$/, "")}&apos;s real website
              </p>
              <p className="mt-1.5">
                This page is rendered inside ORBIT as a <span className="font-medium text-ink">simulated storefront</span> so you can see
                how a listing looks outside the assistant. {retailerMeta.name} is a fictional retailer in ORBIT&apos;s demo feed. You
                can&apos;t order here, and ORBIT never sends you to a real retailer from this page.
              </p>
            </div>

            {related.length > 0 ? (
              <div className="border-t border-line pt-4">
                <p className="text-[0.66rem] font-semibold tracking-[0.16em] text-dim uppercase">Other simulated listings for this product</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {related.map((item) => (
                    <Link
                      key={item.id}
                      href={`/demo-store/${item.retailerId}/${item.id}`}
                      className="rounded-xl border border-line bg-white/[0.02] px-3 py-2 text-xs text-muted transition-colors hover:border-brand/35 hover:text-ink"
                    >
                      {item.retailerName} · <span className="num font-semibold text-ink">{formatINR(item.totalCost)}</span> total
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Buy box */}
          <aside className="border-t border-line bg-navy-950/40 p-5 sm:p-6 lg:border-t-0 lg:border-l">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="font-display num text-4xl font-semibold text-ink">{formatINR(listing.price)}</span>
              {listing.discountPct > 0 ? (
                <>
                  <span className="num text-sm text-dim line-through">{formatINR(listing.mrp)}</span>
                  <span className="num text-sm font-semibold text-mint">{listing.discountPct}% off fictional MRP</span>
                </>
              ) : null}
            </div>
            <p className="mt-1.5 text-xs text-muted">
              {listing.shippingCost === 0 ? "Free simulated delivery" : `+ ${formatINR(listing.shippingCost)} simulated delivery`} · Total{" "}
              <span className="num font-semibold text-ink">{formatINR(listing.totalCost)}</span>
            </p>
            <p className="mt-1 text-[0.68rem] text-dim">Demo price last updated {formatDateShort(listing.lastUpdated.slice(0, 10))}</p>

            <div className="mt-4 grid gap-2">
              <span
                aria-disabled
                className={buttonClasses(
                  "secondary",
                  "lg",
                  "w-full cursor-not-allowed opacity-60",
                )}
              >
                <ShoppingCart className="size-4" /> Add to cart (disabled in demo)
              </span>
              <span className={buttonClasses("ghost", "md", "w-full cursor-not-allowed opacity-60")} aria-disabled>
                <Heart className="size-4" /> Save on {retailerMeta.name.replace(/ Demo$/, "")} (disabled)
              </span>
            </div>
            <p className="mt-2 text-[0.68rem] leading-relaxed text-dim">
              Cart and checkout are intentionally disabled on this simulated storefront. Nothing can be bought or paid for here.
            </p>

            <div className={fits ? "mt-5 rounded-2xl border border-mint/25 bg-mint/[0.045] p-4" : "mt-5 rounded-2xl border border-amber/25 bg-amber/[0.055] p-4"}>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                {fits ? <ShieldCheck className="size-4 text-mint" aria-hidden /> : <CircleAlert className="size-4 text-amber" aria-hidden />}
                ORBIT budget check · {product.budget.label}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {fits ? (
                  <>
                    Total {formatINR(listing.totalCost)} fits the {formatINR(product.budget.remainingBefore)} left in{" "}
                    {product.budget.label.toLowerCase()} this month, leaving{" "}
                    <span className="num font-semibold text-mint">{formatINR(Math.max(0, product.budget.remainingBefore - listing.totalCost))}</span>.
                  </>
                ) : (
                  <>
                    Total {formatINR(listing.totalCost)} is{" "}
                    <span className="num font-semibold text-amber">{formatINR(listing.totalCost - product.budget.remainingBefore)}</span> more than the{" "}
                    {formatINR(product.budget.remainingBefore)} left in {product.budget.label.toLowerCase()} this month. ORBIT won&apos;t call
                    it affordable.
                  </>
                )}
              </p>
              <Link href={`/shopping/${product.id}`} className={buttonClasses("primary", "md", "mt-3 w-full")}>
                {fits && inStock ? "Record demo purchase in ORBIT" : "Open in ORBIT"} <ArrowRight className="size-4" />
              </Link>
              <p className="mt-2 text-center text-[0.66rem] text-dim">
                The budget check decides whether it can be bought — this storefront doesn&apos;t.
              </p>
            </div>

            <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-[0.7rem] leading-relaxed text-muted">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden />
                {isBest ? "This listing has the lowest simulated total cost after delivery." : `Cheaper simulated listing exists on ${product.bestListing.retailerName} (${formatINR(product.bestListing.totalCost)} total).`}
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden />
                Prices for this listing come from ORBIT&apos;s deterministic demo feed — not {retailerMeta.name}&apos;s systems.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden />
                Price alerts and history live on the ORBIT product page.
              </li>
            </ul>
            <div className="mt-4">
              <Badge tone="outline" icon={Info}>
                Retailer feed: {retailerMeta.note}
              </Badge>
            </div>
          </aside>
        </div>
      </Card>

      <InlineNote tone="neutral" icon={FlaskConical}>
        <span className="font-medium text-ink">Nothing here is real.</span> {retailerMeta.name} is a made-up retailer in ORBIT&apos;s
        demo catalogue. Prices, stock, ratings and delivery times are simulated, and this page never links to an external retailer
        website or processes an order.
      </InlineNote>

      <DemoBanner text="This simulated storefront exists to make ORBIT's demo catalogue feel concrete. All products, brands, retailers, prices, reviews and stock levels are fictional. ORBIT does not scrape or embed live retailer pages." />
    </div>
  );
}
