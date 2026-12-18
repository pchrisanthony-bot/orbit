import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await getSessionUser();
  if (user) {
    const row = getDb().prepare("SELECT onboarding_complete FROM profiles WHERE user_id = ?").get(user.id) as
      | { onboarding_complete: number }
      | undefined;
    redirect(row?.onboarding_complete ? "/dashboard" : "/onboarding");
  }
  const params = await searchParams;
  return <AuthForm mode="login" autoDemo={params.demo === "1"} />;
}
