import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/onboarding-wizard";
import { getSessionUser } from "@/lib/auth/session";
import { getProfile } from "@/lib/server/plan";
import { createEmptyProfile } from "@/lib/engine/finance";

export const metadata: Metadata = { title: "Build your plan" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const saved = getProfile(user.id);
  if (saved?.complete) redirect("/dashboard");

  return (
    <OnboardingWizard
      userName={user.name}
      initialProfile={saved?.profile ?? createEmptyProfile()}
    />
  );
}
