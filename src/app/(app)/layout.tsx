import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { ToastProvider } from "@/components/toast";
import { getSessionUser } from "@/lib/auth/session";
import { getProfile } from "@/lib/server/plan";
import { getUnreadNotificationCount } from "@/lib/server/portfolio";
import { DEMO_ACCOUNT } from "@/lib/constants";

export const dynamic = "force-dynamic";

/**
 * Authenticated shell for every ORBIT destination. Unauthenticated visitors go
 * to sign-in; signed-in users who haven't finished onboarding go to the wizard.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const profile = getProfile(user.id);
  if (!profile?.complete) redirect("/onboarding");

  const unreadCount = getUnreadNotificationCount(user.id);

  return (
    <ToastProvider>
      <AppShell
        user={{ name: user.name, email: user.email }}
        unreadCount={unreadCount}
        isDemoAccount={user.email === DEMO_ACCOUNT.email}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
