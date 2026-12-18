"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BellRing,
  CalendarRange,
  Check,
  CheckCheck,
  CircleAlert,
  Mail,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";
import { Badge, Button, buttonClasses, Card, EmptyState, Segmented, type BadgeTone } from "@/components/ui";
import { useToast } from "@/components/toast";
import { api } from "@/lib/client/api";
import { NOTIFICATION_TYPES } from "@/lib/constants";
import { cn, timeAgo } from "@/lib/format";
import type { NotificationRow } from "@/lib/server/portfolio";

const TYPE_META: Record<string, { icon: LucideIcon; tone: BadgeTone; className: string }> = {
  price_alert: { icon: BellRing, tone: "cyan", className: "border-brand/25 bg-brand/10 text-brand" },
  goal: { icon: Target, tone: "violet", className: "border-violet/25 bg-violet/10 text-[#b9b0ff]" },
  review: { icon: CalendarRange, tone: "amber", className: "border-amber/25 bg-amber/10 text-amber" },
  system: { icon: Sparkles, tone: "mint", className: "border-mint/25 bg-mint/10 text-mint" },
  welcome: { icon: Sparkles, tone: "cyan", className: "border-brand/25 bg-brand/10 text-brand" },
};

const FALLBACK_META = { icon: Sparkles, tone: "neutral" as BadgeTone, className: "border-line bg-white/[0.03] text-muted" };

export function NotificationsClient({ notifications }: { notifications: NotificationRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const unreadCount = useMemo(() => notifications.filter((item) => !item.is_read).length, [notifications]);
  const visible = useMemo(
    () => (filter === "unread" ? notifications.filter((item) => !item.is_read) : notifications),
    [notifications, filter],
  );

  async function setRead(id: string, read: boolean) {
    if (busyId) return;
    setBusyId(id);
    const result = await api(`/api/notifications/${id}`, { method: "PATCH", body: { read } });
    setBusyId(null);
    if (!result.ok) {
      toast.push({ title: "Couldn't update notification", description: result.error, tone: "error" });
      return;
    }
    router.refresh();
  }

  async function markAllRead() {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    const result = await api("/api/notifications/read-all", { method: "POST" });
    setMarkingAll(false);
    if (!result.ok) {
      toast.push({ title: "Couldn't mark notifications read", description: result.error, tone: "error" });
      return;
    }
    toast.push({ title: "All caught up", description: `${unreadCount} notification${unreadCount === 1 ? "" : "s"} marked as read.`, tone: "success" });
    router.refresh();
  }

  async function openAndRead(item: NotificationRow) {
    if (!item.is_read) {
      await api(`/api/notifications/${item.id}`, { method: "PATCH", body: { read: true } });
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          options={[
            { value: "all", label: `All (${notifications.length})` },
            { value: "unread", label: `Unread (${unreadCount})` },
          ]}
          value={filter}
          onChange={setFilter}
          ariaLabel="Filter notifications"
        />
        <Button variant="secondary" size="sm" onClick={() => void markAllRead()} loading={markingAll} disabled={unreadCount === 0 || markingAll}>
          {!markingAll ? <CheckCheck className="size-4" /> : null}
          Mark all as read
        </Button>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={notifications.length === 0 ? BellRing : CheckCheck}
          title={notifications.length === 0 ? "No notifications yet" : "You're all caught up"}
          body={
            notifications.length === 0
              ? "Price alerts, goal milestones and monthly review reminders will appear here. Set a price alert on any demo product to see it in action."
              : "Every notification has been read. New price-alert signals and goal updates will show up here."
          }
          action={
            notifications.length === 0 ? (
              <Link href="/watch" className={buttonClasses("primary", "md")}>
                <BellRing className="size-4" /> Go to Price Watch
              </Link>
            ) : (
              <Button variant="secondary" onClick={() => setFilter("all")}>
                Show all notifications
              </Button>
            )
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {visible.map((item) => {
            const meta = TYPE_META[item.notification_type] ?? FALLBACK_META;
            const Icon = meta.icon;
            const unread = !item.is_read;
            return (
              <li key={item.id}>
                <Card
                  className={cn(
                    "flex items-start gap-3.5 p-4 transition-colors sm:p-5",
                    unread ? "border-brand/30 bg-brand/[0.035]" : "opacity-90",
                  )}
                >
                  <div className={cn("mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border", meta.className)}>
                    <Icon className="size-4" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={cn("text-sm text-ink", unread ? "font-semibold" : "font-medium")}>{item.title}</h3>
                      <Badge tone={meta.tone}>{NOTIFICATION_TYPES[item.notification_type as keyof typeof NOTIFICATION_TYPES] ?? "Update"}</Badge>
                      {unread ? <span className="pulse-dot size-1.5 rounded-full bg-brand" aria-label="Unread" /> : null}
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.message}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <span className="text-[0.68rem] text-dim">{timeAgo(item.created_at)}</span>
                      {item.href ? (
                        <Link
                          href={item.href}
                          onClick={() => void openAndRead(item)}
                          className="text-xs font-semibold text-brand underline-offset-2 hover:text-cyan-200 hover:underline"
                        >
                          Open related page →
                        </Link>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {unread ? (
                      <Button variant="soft" size="sm" onClick={() => void setRead(item.id, true)} loading={busyId === item.id} disabled={busyId !== null}>
                        {busyId !== item.id ? <Check className="size-3.5" /> : null}
                        Mark read
                      </Button>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => void setRead(item.id, false)} loading={busyId === item.id} disabled={busyId !== null}>
                        Mark unread
                      </Button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-start gap-2 text-[0.7rem] leading-relaxed text-dim">
        <Mail className="mt-0.5 size-3.5 shrink-0" />
        Notifications here are in-app only. Email delivery is not switched on in this MVP; manage which in-app alerts you receive in
        Settings → Notifications.
      </p>
      <p className="flex items-start gap-2 text-[0.7rem] leading-relaxed text-dim">
        <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
        Price-alert notifications are based on ORBIT&apos;s simulated demo price feed, not live retailer prices.
      </p>
    </div>
  );
}
