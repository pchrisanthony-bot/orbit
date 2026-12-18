import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NotificationsClient } from "@/components/notifications-client";
import { buttonClasses } from "@/components/button-classes";
import { PageHeader } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getNotificationRows } from "@/lib/server/portfolio";
import Link from "next/link";
import { Settings2 } from "lucide-react";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const notifications = getNotificationRows(user.id, 100);
  const unread = notifications.filter((item) => !item.is_read).length;

  return (
    <div>
      <PageHeader
        eyebrow="Notifications"
        title="Alerts, milestones and plan updates."
        subtitle={
          unread > 0
            ? `You have ${unread} unread notification${unread === 1 ? "" : "s"}. Price-alert signals are generated from the simulated demo price feed.`
            : "Everything here is generated from your own plan, goals and the simulated demo price feed — nothing else."
        }
        actions={
          <Link href="/settings?tab=notifications" className={buttonClasses("secondary", "md")}>
            <Settings2 className="size-4" /> Notification settings
          </Link>
        }
      />
      <NotificationsClient notifications={notifications} />
    </div>
  );
}
