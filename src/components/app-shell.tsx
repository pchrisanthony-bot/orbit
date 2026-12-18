"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarRange,
  ChevronDown,
  CircleHelp,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  ScanLine,
  Settings,
  ShoppingBag,
  Sparkles,
  Target,
  Wallet,
  Radar,
} from "lucide-react";
import { cn } from "@/lib/format";
import { api } from "@/lib/client/api";
import { Wordmark } from "@/components/brand";

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/money", label: "My Money", icon: Wallet },
  { href: "/shopping", label: "Smart Shopping", icon: ShoppingBag },
  { href: "/watch", label: "Price Watch", icon: Radar },
  { href: "/goals", label: "Goals & Savings", icon: Target },
];

const SECONDARY_NAV = [
  { href: "/quick-commerce", label: "Quick Commerce", icon: ScanLine },
  { href: "/review", label: "Monthly Review", icon: CalendarRange },
  { href: "/assistant", label: "Ask ORBIT", icon: Sparkles },
  { href: "/notifications", label: "Notifications", icon: Bell },
];

const FOOTER_NAV = [
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help & Support", icon: CircleHelp },
];

const MOBILE_NAV = [PRIMARY_NAV[0], PRIMARY_NAV[1], PRIMARY_NAV[2], PRIMARY_NAV[3], PRIMARY_NAV[4]];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  badge,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: typeof Bell;
  active: boolean;
  badge?: number;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
        active ? "bg-brand/[0.09] text-ink" : "text-muted hover:bg-white/[0.04] hover:text-ink",
      )}
    >
      {active ? <span className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand" /> : null}
      <Icon className={cn("size-[18px] shrink-0 transition-colors", active ? "text-brand" : "text-dim group-hover:text-ink")} aria-hidden />
      <span className="flex-1 truncate">{label}</span>
      {badge && badge > 0 ? (
        <span className="rounded-full bg-coral px-1.5 py-0.5 text-[0.65rem] font-bold text-navy-950">{badge > 9 ? "9+" : badge}</span>
      ) : null}
    </Link>
  );
}

export function AppShell({
  user,
  unreadCount,
  isDemoAccount,
  children,
}: {
  user: { name: string; email: string };
  unreadCount: number;
  isDemoAccount: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const current =
    [...PRIMARY_NAV, ...SECONDARY_NAV, ...FOOTER_NAV].find((item) => isActive(pathname, item.href))?.label ?? "ORBIT";
  const unread = unreadCount;

  async function signOut() {
    setSigningOut(true);
    await api("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-navy-900">
      {/* Ambient background */}
      <div className="pointer-events-none fixed inset-0 -z-0">
        <div className="absolute inset-0 bg-[radial-gradient(70%_45%_at_15%_-5%,rgba(103,232,249,0.09),transparent_65%),radial-gradient(55%_40%_at_95%_0%,rgba(139,124,255,0.11),transparent_65%)]" />
      </div>

      {/* Desktop sidebar */}
      <aside className="glass fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-line lg:flex">
        <div className="px-5 pt-6 pb-5">
          <Wordmark href="/dashboard" showTag />
        </div>
        <nav className="thin-scroll flex-1 overflow-y-auto px-3 pb-4" aria-label="Primary navigation">
          <p className="px-3 pt-2 pb-2 text-[0.62rem] font-semibold tracking-[0.2em] text-dim uppercase">Plan</p>
          <div className="space-y-1">
            {PRIMARY_NAV.map((item) => (
              <NavLink key={item.href} {...item} active={isActive(pathname, item.href)} />
            ))}
          </div>
          <p className="px-3 pt-6 pb-2 text-[0.62rem] font-semibold tracking-[0.2em] text-dim uppercase">Understand</p>
          <div className="space-y-1">
            {SECONDARY_NAV.map((item) => (
              <NavLink key={item.href} {...item} active={isActive(pathname, item.href)} badge={item.href === "/notifications" ? unread : undefined} />
            ))}
          </div>
          <p className="px-3 pt-6 pb-2 text-[0.62rem] font-semibold tracking-[0.2em] text-dim uppercase">Account</p>
          <div className="space-y-1">
            {FOOTER_NAV.map((item) => (
              <NavLink key={item.href} {...item} active={isActive(pathname, item.href)} />
            ))}
          </div>
        </nav>
        <div className="m-3 rounded-2xl border border-amber/20 bg-amber/[0.05] p-3.5">
          <div className="flex items-center gap-2 text-[0.68rem] font-semibold tracking-wide text-amber uppercase">
            <FlaskConical className="size-3.5" aria-hidden />
            Demo environment
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Products, retailers and price histories are simulated. No live retailer or bank account is connected.
          </p>
        </div>
        <div className="border-t border-line px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand/30 to-violet/30 text-xs font-bold text-ink ring-1 ring-white/10">
              {initialsOf(user.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
              <p className="truncate text-[0.7rem] text-dim">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              aria-label="Sign out"
              title="Sign out"
              className="rounded-lg p-2 text-muted transition-colors hover:bg-white/5 hover:text-coral disabled:opacity-50"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="relative lg:pl-[264px]">
        {/* Top bar */}
        <header className="glass sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="lg:hidden">
              <Wordmark href="/dashboard" />
            </div>
            <div className="hidden min-w-0 lg:block">
              <p className="text-[0.65rem] font-semibold tracking-[0.2em] text-dim uppercase">ORBIT</p>
              <p className="font-display truncate text-lg font-semibold text-ink">{current}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isDemoAccount ? (
              <span className="hidden items-center gap-1.5 rounded-full border border-violet/25 bg-violet/10 px-2.5 py-1 text-[0.68rem] font-semibold text-[#c2bbff] sm:inline-flex">
                Demo account
              </span>
            ) : null}
            <Link
              href="/notifications"
              aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
              className="relative flex size-10 items-center justify-center rounded-xl border border-line bg-white/[0.03] text-muted transition-colors hover:border-brand/35 hover:text-ink"
            >
              <Bell className="size-[18px]" />
              {unread > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-coral px-1 text-[0.62rem] font-bold text-navy-950 ring-2 ring-navy-900">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </Link>
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((value) => !value)}
                className="flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-1.5 pr-2 pl-1.5 text-left transition-colors hover:border-brand/35"
              >
                <span className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand/30 to-violet/30 text-[0.68rem] font-bold text-ink">
                  {initialsOf(user.name)}
                </span>
                <span className="hidden max-w-[7.5rem] truncate text-xs font-semibold text-ink sm:block">{user.name.split(" ")[0]}</span>
                <ChevronDown className="size-3.5 text-dim" aria-hidden />
              </button>
              {menuOpen ? (
                <div
                  role="menu"
                  className="anim-scale-in absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-line-strong bg-panel shadow-2xl"
                >
                  <div className="border-b border-line px-4 py-3">
                    <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                  </div>
                  <div className="p-1.5">
                    {[...SECONDARY_NAV, ...FOOTER_NAV].map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-white/[0.05] hover:text-ink"
                      >
                        <item.icon className="size-4" aria-hidden />
                        {item.label}
                      </Link>
                    ))}
                  </div>
                  <div className="border-t border-line p-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={signOut}
                      disabled={signingOut}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-coral transition-colors hover:bg-coral/10 disabled:opacity-50"
                    >
                      <LogOut className="size-4" aria-hidden />
                      {signingOut ? "Signing out…" : "Sign out"}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-28 sm:px-6 sm:pt-8 lg:px-8 lg:pb-12">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Primary"
        className="glass fixed inset-x-0 bottom-0 z-40 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center gap-1 px-1 pt-2.5 pb-2 text-[0.62rem] font-medium transition-colors",
                  active ? "text-brand" : "text-dim hover:text-muted",
                )}
              >
                {active ? <span className="absolute top-0 h-[2px] w-8 rounded-full bg-brand" /> : null}
                <item.icon className="size-[20px]" aria-hidden />
                <span className="max-w-full truncate">{item.label.replace(" & Savings", "")}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
