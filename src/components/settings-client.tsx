"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  Check,
  CircleAlert,
  Database,
  FlaskConical,
  Info,
  LogOut,
  Mail,
  Plug,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Chip,
  Field,
  InlineNote,
  Input,
  Modal,
  RupeeInput,
  SectionTitle,
  Segmented,
  Select,
  Toggle,
  type BadgeTone,
} from "@/components/ui";
import { useToast } from "@/components/toast";
import { api } from "@/lib/client/api";
import { EMPTY_SHOPPING_PREFERENCES, type ShoppingPreferences } from "@/lib/catalog/types";
import { DEMO_RETAILERS, PRODUCT_CATEGORIES } from "@/lib/constants";
import type { NotificationPreferences } from "@/lib/server/preferences";
import type { ProviderStatus } from "@/lib/providers/types";
import { cn } from "@/lib/format";

function formatRefreshedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(date);
}

type Tab = "account" | "notifications" | "shopping" | "data";

const TABS: { value: Tab; label: string; icon: LucideIcon }[] = [
  { value: "account", label: "Account", icon: UserRound },
  { value: "notifications", label: "Notifications", icon: BellRing },
  { value: "shopping", label: "Shopping", icon: ShoppingBag },
  { value: "data", label: "Data & demo", icon: Database },
];

const CAPABILITY_LABELS: Record<string, string> = {
  search: "Search",
  productDetails: "Product details",
  offers: "Offers",
  priceHistory: "Price history",
  priceTracking: "Price tracking",
  trends: "Trends",
  live: "Live data",
};

const MODE_BADGE: Record<ProviderStatus["mode"], { label: string; tone: BadgeTone }> = {
  demo: { label: "Demo data · active", tone: "amber" },
  live: { label: "Live · active", tone: "mint" },
  not_configured: { label: "Not connected", tone: "neutral" },
};

interface RefreshResult {
  checkedListings: number;
  changedListings: number;
  priceDrops: number;
  alertsChecked: number;
  alertsTriggered: number;
  notificationsCreated: number;
  refreshedAt: string;
}

export function SettingsClient({
  userName,
  userEmail,
  isDemoAccount,
  emailConfigured,
  notificationPreferences,
  shoppingPreferences,
  providerStatuses,
  brandOptions,
  colorOptions,
  initialTab,
}: {
  userName: string;
  userEmail: string;
  isDemoAccount: boolean;
  emailConfigured: boolean;
  notificationPreferences: NotificationPreferences;
  shoppingPreferences: ShoppingPreferences;
  providerStatuses: ProviderStatus[];
  brandOptions: string[];
  colorOptions: string[];
  initialTab: Tab;
}) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(initialTab);

  // ── Account ──────────────────────────────────────────────────────────────
  const [name, setName] = useState(userName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setName(userName);
  }, [userName]);

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingName) return;
    if (name.trim().length < 2) {
      setNameError("Enter your name (at least 2 characters).");
      return;
    }
    setSavingName(true);
    setNameError(null);
    const result = await api<{ name: string }>("/api/account", { method: "PATCH", body: { name: name.trim() } });
    setSavingName(false);
    if (!result.ok) {
      setNameError(result.error);
      return;
    }
    toast.push({ title: "Name updated", description: `You'll be greeted as ${result.data.name}.`, tone: "success" });
    router.refresh();
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    await api("/api/auth/logout", { method: "POST" });
    setSigningOut(false);
    router.replace("/login");
    router.refresh();
  }

  // ── Notifications ────────────────────────────────────────────────────────
  const [notif, setNotif] = useState<NotificationPreferences>(notificationPreferences);
  const [savingNotif, setSavingNotif] = useState(false);

  useEffect(() => {
    setNotif(notificationPreferences);
  }, [notificationPreferences]);

  const notifDirty = (Object.keys(notif) as (keyof NotificationPreferences)[]).some((key) => notif[key] !== notificationPreferences[key]);

  async function saveNotifications() {
    if (savingNotif) return;
    setSavingNotif(true);
    const result = await api("/api/settings/notifications", { method: "PUT", body: notif });
    setSavingNotif(false);
    if (!result.ok) {
      toast.push({ title: "Couldn't save notification settings", description: result.error, tone: "error" });
      return;
    }
    toast.push({ title: "Notification settings saved", description: "Your in-app notification preferences are updated.", tone: "success" });
    router.refresh();
  }

  // ── Shopping preferences ─────────────────────────────────────────────────
  const [shop, setShop] = useState<ShoppingPreferences>(shoppingPreferences);
  const [savingShop, setSavingShop] = useState(false);
  const [shopError, setShopError] = useState<string | null>(null);

  useEffect(() => {
    setShop(shoppingPreferences);
  }, [shoppingPreferences]);

  const toggleArray = (key: "categories" | "brands" | "colors", value: string) => {
    setShopError(null);
    setShop((current) => {
      const list = current[key];
      return { ...current, [key]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value] };
    });
  };

  async function saveShopping() {
    if (savingShop) return;
    if (shop.minPrice !== null && shop.maxPrice !== null && shop.minPrice > shop.maxPrice) {
      setShopError("Minimum price can't be higher than maximum price.");
      return;
    }
    setSavingShop(true);
    setShopError(null);
    const result = await api("/api/settings/shopping", { method: "PUT", body: shop });
    setSavingShop(false);
    if (!result.ok) {
      setShopError(result.error);
      return;
    }
    toast.push({ title: "Shopping preferences saved", description: "Product relevance ranking and filter defaults now use these preferences.", tone: "success" });
    router.refresh();
  }

  function resetShopping() {
    setShopError(null);
    setShop({ ...EMPTY_SHOPPING_PREFERENCES, sizes: {} });
  }

  // ── Data & demo actions ──────────────────────────────────────────────────
  const [refreshing, setRefreshing] = useState(false);
  const [confirm, setConfirm] = useState<"demo-reset" | "clear" | "delete" | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<string | null>(null);

  async function refreshDemo() {
    if (refreshing) return;
    setRefreshing(true);
    const result = await api<{ result: RefreshResult }>("/api/demo/refresh", { method: "POST" });
    setRefreshing(false);
    if (!result.ok) {
      toast.push({ title: "Couldn't refresh demo prices", description: result.error, tone: "error" });
      return;
    }
    const summary = result.data.result;
    setLastRefresh(summary.refreshedAt);
    toast.push({
      title: "Demo prices refreshed",
      description: `${summary.checkedListings} listings checked · ${summary.changedListings} changed · ${summary.alertsTriggered} alert signal${summary.alertsTriggered === 1 ? "" : "s"} · ${summary.notificationsCreated} notification${summary.notificationsCreated === 1 ? "" : "s"}.`,
      tone: "success",
    });
    router.refresh();
  }

  async function runConfirmed() {
    if (!confirm || confirmBusy) return;
    setConfirmBusy(true);
    if (confirm === "demo-reset") {
      const result = await api("/api/demo/reset", { method: "POST" });
      setConfirmBusy(false);
      if (!result.ok) {
        toast.push({ title: "Couldn't reset demo", description: result.error, tone: "error" });
        return;
      }
      setConfirm(null);
      toast.push({ title: "Demo account restored", description: "Profile, goals, wishlist, alerts, notifications and simulated prices are back to their seeded state.", tone: "success" });
      router.push("/dashboard");
      router.refresh();
      return;
    }
    if (confirm === "clear") {
      const result = await api("/api/account/clear", { method: "POST" });
      setConfirmBusy(false);
      if (!result.ok) {
        toast.push({ title: "Couldn't clear financial data", description: result.error, tone: "error" });
        return;
      }
      setConfirm(null);
      toast.push({ title: "Financial data cleared", description: "Your login is intact. Build a fresh plan whenever you're ready.", tone: "info" });
      router.push("/onboarding");
      router.refresh();
      return;
    }
    const result = await api("/api/account", { method: "DELETE" });
    setConfirmBusy(false);
    if (!result.ok) {
      toast.push({ title: "Couldn't delete account", description: result.error, tone: "error" });
      return;
    }
    setConfirm(null);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="overflow-x-auto pb-1">
        <Segmented options={TABS} value={tab} onChange={setTab} ariaLabel="Settings sections" />
      </div>

      {/* ── ACCOUNT ───────────────────────────────────────────────────────── */}
      {tab === "account" ? (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Your account" subtitle="Used to greet you and sign you in. ORBIT doesn't connect to your bank or any external identity provider." icon={UserRound} />
            <form onSubmit={saveName} className="space-y-4" noValidate>
              <Field label="Display name" htmlFor="account-name" error={nameError ?? undefined}>
                <Input
                  id="account-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={60}
                  autoComplete="name"
                />
              </Field>
              <Field label="Email address" htmlFor="account-email" hint="Sign-in email can't be changed in this MVP.">
                <Input id="account-email" value={userEmail} readOnly disabled className="opacity-70" />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" loading={savingName} disabled={savingName || name.trim() === userName || name.trim().length < 2}>
                  {!savingName ? <Save className="size-4" /> : null}
                  {name.trim() === userName ? "No changes" : "Save name"}
                </Button>
                {isDemoAccount ? <Badge tone="amber" icon={FlaskConical}>Demo account</Badge> : <Badge tone="outline">Personal account</Badge>}
              </div>
            </form>
          </Card>

          <div className="space-y-4">
            <Card className="p-5 sm:p-6">
              <SectionTitle title="Session" icon={ShieldCheck} />
              <p className="text-sm leading-relaxed text-muted">
                You&apos;re signed in as <span className="font-medium text-ink">{userName}</span>. Sessions last 30 days and are stored
                in an HttpOnly cookie; signing out ends this session on this browser.
              </p>
              <Button variant="secondary" className="mt-4" onClick={() => void signOut()} loading={signingOut}>
                {!signingOut ? <LogOut className="size-4" /> : null}
                Sign out
              </Button>
            </Card>
            <InlineNote tone="info" icon={Info}>
              Want to change income, rent, EMIs or savings? Head to{" "}
              <a href="/money" className="font-semibold text-brand underline-offset-2 hover:underline">
                My Money
              </a>{" "}
              — every change recalculates your safe-to-spend everywhere.
            </InlineNote>
          </div>
        </div>
      ) : null}

      {/* ── NOTIFICATIONS ─────────────────────────────────────────────────── */}
      {tab === "notifications" ? (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title="What ORBIT should tell you"
              subtitle="In-app notifications appear under the bell icon. You're always in control — none of these turn on marketing messages."
              icon={BellRing}
            />
            <div className="divide-y divide-line">
              <Toggle
                label="Price alert signals"
                description="When an active price alert's simulated listing price reaches or drops below your target. Repeated checks won't send duplicates."
                checked={notif.priceAlerts}
                onChange={(value) => setNotif((current) => ({ ...current, priceAlerts: value }))}
              />
              <Toggle
                label="Goal milestones"
                description="When a contribution completes a savings goal, ORBIT records a note in your notifications so you can see what you achieved."
                checked={notif.goalUpdates}
                onChange={(value) => setNotif((current) => ({ ...current, goalUpdates: value }))}
              />
              <Toggle
                label="Monthly review updates"
                description="Preference for monthly review notifications. In this MVP the review is generated on demand in Monthly Review; scheduled reminder delivery isn't active yet."
                checked={notif.monthlyReview}
                onChange={(value) => setNotif((current) => ({ ...current, monthlyReview: value }))}
              />
              <Toggle
                label="Email alerts"
                description={
                  emailConfigured
                    ? "Email delivery is configured on this deployment, but email sending is not enabled in the MVP code — alerts remain in-app for now."
                    : "Email delivery isn't configured here, so this preference can't send email. Your in-app alerts still work."
                }
                checked={notif.emailAlerts && emailConfigured}
                onChange={(value) => setNotif((current) => ({ ...current, emailAlerts: value }))}
                disabled={!emailConfigured}
              />
            </div>

            {!emailConfigured ? (
              <InlineNote tone="warning" icon={Mail} className="mt-4">
                Email alerts need an email provider. Set <code className="font-mono text-[0.7rem]">EMAIL_PROVIDER_API_KEY</code> to
                mark email as configured; the MVP intentionally keeps all delivery in-app either way.
              </InlineNote>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <Button onClick={() => void saveNotifications()} loading={savingNotif} disabled={!notifDirty || savingNotif}>
                {!savingNotif ? <Save className="size-4" /> : null}
                {notifDirty ? "Save notification settings" : "Settings saved"}
              </Button>
              {notifDirty ? <span className="text-xs text-amber">You have unsaved changes.</span> : null}
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionTitle title="How notifications work here" icon={Info} />
            <ul className="space-y-2.5 text-xs leading-relaxed text-muted">
              <li>· Price alerts are evaluated when you set or edit a target, when you press “Refresh demo prices”, and when you press “Re-check alerts” on Price Watch.</li>
              <li>· Alerts fire when the recorded listing price is at or below your target, and ORBIT remembers the last notified price so repeated checks stay quiet.</li>
              <li>· Goal notifications are created when contributions complete a goal.</li>
              <li>· If you turn off price alerts, alerts are still evaluated but no notification is created (the suppression is reported back to you).</li>
              <li>· All prices come from ORBIT&apos;s fictional demo feed — no retailer is contacted and no email is sent.</li>
            </ul>
          </Card>
        </div>
      ) : null}

      {/* ── SHOPPING ──────────────────────────────────────────────────────── */}
      {tab === "shopping" ? (
        <Card className="p-5 sm:p-6">
          <SectionTitle
            title="Shopping preferences"
            subtitle="These shape how Smart Shopping ranks products for you (brand/category relevance is 20% of the product score) and give the filter panel a starting point. They never override your budget."
            icon={ShoppingBag}
            action={
              <Button variant="ghost" size="sm" onClick={resetShopping}>
                <RotateCcw className="size-3.5" /> Clear all
              </Button>
            }
          />

          <div className="space-y-6">
            <div>
              <p className="text-sm font-semibold text-ink">Favourite categories</p>
              <p className="mt-0.5 text-xs text-muted">Products in these categories get a relevance boost in the recommended sort.</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {PRODUCT_CATEGORIES.map((category) => (
                  <Chip
                    key={category.key}
                    active={shop.categories.includes(category.key)}
                    onClick={() => toggleArray("categories", category.key)}
                  >
                    {shop.categories.includes(category.key) ? <Check className="size-3" /> : null}
                    {category.label}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <p className="text-sm font-semibold text-ink">Brands you like</p>
              <p className="mt-0.5 text-xs text-muted">All brands below are fictional demo brands.</p>
              <div className="thin-scroll mt-3 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {brandOptions.map((brand) => (
                  <Chip key={brand} active={shop.brands.includes(brand)} onClick={() => toggleArray("brands", brand)}>
                    {shop.brands.includes(brand) ? <Check className="size-3" /> : null}
                    {brand}
                  </Chip>
                ))}
              </div>
            </div>

            {colorOptions.length > 0 ? (
              <div className="border-t border-line pt-5">
                <p className="text-sm font-semibold text-ink">Colours you reach for</p>
                <p className="mt-0.5 text-xs text-muted">Optional. Adds a small relevance nudge toward matching colour options.</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {colorOptions.map((color) => (
                    <Chip key={color} active={shop.colors.includes(color)} onClick={() => toggleArray("colors", color)}>
                      {shop.colors.includes(color) ? <Check className="size-3" /> : null}
                      {color}
                    </Chip>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Fit for" htmlFor="shop-gender">
                <Select
                  id="shop-gender"
                  value={shop.gender}
                  onChange={(event) => setShop((current) => ({ ...current, gender: event.target.value as ShoppingPreferences["gender"] }))}
                >
                  <option value="any">Anyone</option>
                  <option value="men">Men</option>
                  <option value="women">Women</option>
                  <option value="unisex">Unisex</option>
                </Select>
              </Field>
              <Field label="Condition" htmlFor="shop-condition">
                <Select
                  id="shop-condition"
                  value={shop.condition}
                  onChange={(event) => setShop((current) => ({ ...current, condition: event.target.value as ShoppingPreferences["condition"] }))}
                >
                  <option value="any">New or refurbished</option>
                  <option value="new">New only</option>
                  <option value="refurbished">Refurbished only</option>
                </Select>
              </Field>
              <Field label="Minimum rating" htmlFor="shop-rating">
                <Select
                  id="shop-rating"
                  value={shop.minRating === null ? "any" : String(shop.minRating)}
                  onChange={(event) =>
                    setShop((current) => ({ ...current, minRating: event.target.value === "any" ? null : Number(event.target.value) }))
                  }
                >
                  <option value="any">Any rating</option>
                  <option value="4.5">4.5★ and above</option>
                  <option value="4">4.0★ and above</option>
                  <option value="3.5">3.5★ and above</option>
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="shop-min" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
                    Min total
                  </label>
                  <RupeeInput
                    id="shop-min"
                    value={shop.minPrice ?? 0}
                    onChange={(value) => setShop((current) => ({ ...current, minPrice: value === 0 ? null : value }))}
                    ariaLabel="Minimum total price"
                  />
                </div>
                <div>
                  <label htmlFor="shop-max" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
                    Max total
                  </label>
                  <RupeeInput
                    id="shop-max"
                    value={shop.maxPrice ?? 0}
                    onChange={(value) => setShop((current) => ({ ...current, maxPrice: value === 0 ? null : value }))}
                    ariaLabel="Maximum total price"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-white/[0.02] px-4 py-3 text-xs leading-relaxed text-muted">
              <span className="font-semibold text-ink">Demo retailers:</span>{" "}
              {DEMO_RETAILERS.map((retailer) => retailer.name).join(" · ")}. All are simulated feeds; ORBIT doesn&apos;t integrate
              with live retailer accounts in this MVP.
            </div>

            {shopError ? (
              <p role="alert" className="flex items-start gap-2 text-xs text-coral">
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" /> {shopError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
              <Button onClick={() => void saveShopping()} loading={savingShop} disabled={savingShop}>
                {!savingShop ? <Save className="size-4" /> : null}
                Save shopping preferences
              </Button>
              <span className="text-xs text-dim">Saved preferences also pre-fill Smart Shopping filters after you refresh the page.</span>
            </div>
          </div>
        </Card>
      ) : null}

      {/* ── DATA & DEMO ───────────────────────────────────────────────────── */}
      {tab === "data" ? (
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title="Data sources"
              subtitle="ORBIT's catalogue comes from a simulated demo provider. Live retailer adapters exist as honest placeholders and are not connected."
              icon={Plug}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              {providerStatuses.map((provider) => {
                const badge = MODE_BADGE[provider.mode] ?? MODE_BADGE.not_configured;
                return (
                  <div
                    key={provider.id}
                    className={cn(
                      "rounded-2xl border p-4",
                      provider.mode === "demo"
                        ? "border-amber/25 bg-amber/[0.04]"
                        : "border-line bg-white/[0.015]",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-ink">{provider.displayName}</p>
                        <p className="mt-0.5 text-[0.68rem] text-dim">{provider.id}</p>
                      </div>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-muted">{provider.detail}</p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {Object.entries(provider.capabilities).map(([key, enabled]) => (
                        <span
                          key={key}
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[0.62rem] font-medium",
                            enabled
                              ? "border-line-strong bg-white/[0.04] text-muted"
                              : "border-line bg-transparent text-dim line-through",
                          )}
                        >
                          {CAPABILITY_LABELS[key] ?? key}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 flex items-start gap-2 text-[0.7rem] leading-relaxed text-dim">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              ORBIT does not scrape retailer websites. Connecting a live feed requires an authorised API or affiliate agreement
              and a code change; see the integration docs for the adapter contract.
            </p>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-5 sm:p-6">
              <SectionTitle
                title="Demo price feed"
                subtitle="Generates the next simulated observation for every demo listing and re-evaluates your alerts."
                icon={FlaskConical}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => void refreshDemo()} loading={refreshing}>
                  {!refreshing ? <RefreshCw className="size-4" /> : null}
                  Refresh demo prices
                </Button>
                {lastRefresh ? (
                  <span className="text-xs text-muted">
                    Last refreshed {formatRefreshedAt(lastRefresh)}
                  </span>
                ) : null}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                No retailer is contacted. Prices, stock and price history remain fictional demo data, clearly labelled wherever
                they appear.
              </p>
              {isDemoAccount ? (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-sm font-semibold text-ink">Reset the demo account</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Restores Aarav Mehta&apos;s seeded profile, goals, wishlist, alerts, notifications, transactions and price
                    history. Anything you changed in the demo account is discarded.
                  </p>
                  <Button variant="secondary" className="mt-3" onClick={() => setConfirm("demo-reset")}>
                    <RotateCcw className="size-4" /> Reset demo data
                  </Button>
                </div>
              ) : (
                <InlineNote tone="neutral" className="mt-4">
                  Resetting to the seeded demo is only available when signed in to the demo account (demo@orbit.money).
                </InlineNote>
              )}
            </Card>

            <Card className="border-coral/20 p-5 sm:p-6">
              <SectionTitle
                title="Your financial data"
                subtitle="Clear your planning records or delete the account entirely. There is no soft-delete or hidden backup in this MVP."
                icon={ShieldCheck}
              />
              <div className="space-y-4">
                <div className="rounded-2xl border border-line bg-white/[0.02] p-4">
                  <p className="text-sm font-semibold text-ink">Clear financial data</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Removes your profile, plan, allocation, goals, transactions, wishlist, price alerts, notifications,
                    preferences and active sessions. Your login stays, and you&apos;ll be taken back to onboarding.
                  </p>
                  <Button variant="secondary" className="mt-3" onClick={() => setConfirm("clear")}>
                    <Trash2 className="size-4" /> Clear financial data
                  </Button>
                </div>
                <div className="rounded-2xl border border-coral/25 bg-coral/[0.035] p-4">
                  <p className="text-sm font-semibold text-coral">Delete account</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Permanently deletes your login and every record tied to it — plan, goals, transactions, wishlist, alerts,
                    notifications and preferences. This can&apos;t be undone.
                  </p>
                  <Button variant="danger" className="mt-3" onClick={() => setConfirm("delete")}>
                    <Trash2 className="size-4" /> Delete my account
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {/* Confirm modal */}
      <Modal
        open={confirm !== null}
        onClose={() => {
          if (!confirmBusy) setConfirm(null);
        }}
        title={
          confirm === "demo-reset"
            ? "Restore the demo account?"
            : confirm === "clear"
              ? "Clear all financial data?"
              : "Delete your account permanently?"
        }
        description={
          confirm === "demo-reset"
            ? "The demo account returns to its original seeded state, including profile, goals, wishlist, alerts, notifications and simulated prices."
            : confirm === "clear"
              ? "Your login and email stay. Everything you entered about your money is removed and you'll start onboarding again."
              : "This removes your login and all ORBIT data for this account. It cannot be undone."
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)} disabled={confirmBusy}>
              Cancel
            </Button>
            <Button
              variant={confirm === "demo-reset" ? "primary" : "danger"}
              onClick={() => void runConfirmed()}
              loading={confirmBusy}
            >
              {confirm === "demo-reset" ? "Reset demo" : confirm === "clear" ? "Clear financial data" : "Delete account"}
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-muted">
          {confirm === "delete"
            ? "Tip: if you only want to re-plan without losing your login, use “Clear financial data” instead."
            : confirm === "demo-reset"
              ? "This is useful after testing shopping, alerts or goals so the next person sees the original demo."
              : "You can rebuild your plan right after; past months' transactions will be gone."}
        </p>
      </Modal>
    </div>
  );
}
