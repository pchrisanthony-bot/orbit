import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ORBIT — Know what you can afford. Discover what is worth buying.",
    template: "%s · ORBIT",
  },
  description:
    "ORBIT is an India-first personal finance and shopping assistant: plan your salary, protect savings, see your real safe-to-spend, and shop with budget-aware price intelligence.",
  applicationName: "ORBIT",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "ORBIT", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#080E1D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body className="min-h-dvh bg-navy-900 font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
