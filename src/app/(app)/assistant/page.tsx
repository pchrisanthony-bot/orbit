import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AssistantChat } from "@/components/assistant-chat";
import { PageHeader } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Assistant" };
export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <div>
      <PageHeader
        eyebrow="Ask ORBIT"
        title="Straight answers, calculated from your money."
        subtitle="A rules-based assistant that reads your plan, budgets, goals, recorded transactions and the demo price catalogue. It explains the arithmetic — it doesn't guess, and no external AI service is involved."
      />
      <AssistantChat userName={user.name} />
    </div>
  );
}
