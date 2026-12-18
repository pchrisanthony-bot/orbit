import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SettingsClient } from "@/components/settings-client";
import { PageHeader } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { DEMO_ACCOUNT } from "@/lib/constants";
import { getProviderStatuses } from "@/lib/providers/registry";
import { loadCatalog } from "@/lib/server/catalog";
import { EMAIL_DELIVERY_CONFIGURED, getNotificationPreferences, getShoppingPreferences } from "@/lib/server/preferences";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const TABS = ["account", "notifications", "shopping", "data"] as const;
type SettingsTab = (typeof TABS)[number];

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab: SettingsTab = TABS.includes(rawTab as SettingsTab) ? (rawTab as SettingsTab) : "account";

  const catalog = loadCatalog();
  const brandOptions = Array.from(new Set(catalog.map((product) => product.brand))).sort((a, b) => a.localeCompare(b));
  const colorOptions = Array.from(new Set(catalog.flatMap((product) => product.colors))).sort((a, b) => a.localeCompare(b));

  return (
    <div>
      <PageHeader
        eyebrow="Settings"
        title="Account, notifications and data."
        subtitle="Manage how ORBIT greets you, what it notifies you about, how products are ranked for you, and exactly what happens to your data."
      />
      <SettingsClient
        userName={user.name}
        userEmail={user.email}
        isDemoAccount={user.email === DEMO_ACCOUNT.email}
        emailConfigured={EMAIL_DELIVERY_CONFIGURED}
        notificationPreferences={getNotificationPreferences(user.id)}
        shoppingPreferences={getShoppingPreferences(user.id)}
        providerStatuses={getProviderStatuses()}
        brandOptions={brandOptions}
        colorOptions={colorOptions}
        initialTab={initialTab}
      />
    </div>
  );
}
