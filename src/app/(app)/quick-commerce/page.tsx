import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { QuickCommerceClient } from "@/components/quick-commerce-client";
import { PageHeader } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getQuickCommerceWorkspace } from "@/lib/server/quick-commerce";

export const metadata: Metadata = { title: "Quick Commerce" };
export const dynamic = "force-dynamic";

export default async function QuickCommercePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const workspace = getQuickCommerceWorkspace(user.id);

  return (
    <div>
      <PageHeader
        eyebrow="Zero-Cost Quick Commerce"
        title="Grocery prices — captured privately, verified by you."
        subtitle="Capture prices from Blinkit, Zepto, Swiggy Instamart or BigBasket with client-side Tesseract.js OCR, record manual checks, explore Open Food Facts & Open Prices, or compare live on Smartprix."
      />
      <QuickCommerceClient
        initialItems={workspace.items}
        initialTotalObservations={workspace.totalObservations}
        initialActiveAlerts={workspace.activeAlerts}
      />
    </div>
  );
}
