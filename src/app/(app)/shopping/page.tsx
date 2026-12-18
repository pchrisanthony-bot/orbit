import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ScanLine } from "lucide-react";
import { ShoppingClient } from "@/components/shopping-client";
import { buttonClasses } from "@/components/button-classes";
import { PageHeader } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { formatINR } from "@/lib/format";
import { getProductViews } from "@/lib/server/catalog";

export const metadata: Metadata = { title: "Smart Shopping" };
export const dynamic = "force-dynamic";

export default async function ShoppingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { products, preferences, context } = getProductViews(user.id);
  if (!context) redirect("/onboarding");

  const fitsCount = products.filter((product) => product.budget.fits).length;

  return (
    <div>
      <PageHeader
        eyebrow="Smart Shopping"
        title="What's worth buying — and what fits this month."
        subtitle={`${fitsCount} of ${products.length} demo products fit your remaining category budgets right now, out of ${formatINR(context.allocation.remainingTotal)} still unspent across your flexible categories. Prices are simulated and shown transparently.`}
        actions={
          <Link href="/quick-commerce" className={buttonClasses("secondary", "md")}>
            <ScanLine className="size-4" /> Real Grocery Tracker <ArrowRight className="size-4" />
          </Link>
        }
      />
      <ShoppingClient products={products} preferences={preferences} />
    </div>
  );
}
