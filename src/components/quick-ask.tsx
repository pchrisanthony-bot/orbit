"use client";

import { useState, type FormEvent } from "react";
import { Send, Sparkles } from "lucide-react";
import { AssistantReplyView } from "@/components/assistant-reply";
import { Button, InlineNote } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { AssistantReply } from "@/lib/assistant/engine";

const STARTERS = [
  "How much can I spend this weekend?",
  "Can I afford a ₹20,000 phone?",
  "Which expenses increased this month?",
];

/** Small inline assistant used on the dashboard. Same deterministic API. */
export function QuickAsk({ userName }: { userName: string }) {
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<AssistantReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    const result = await api<{ reply: AssistantReply }>("/api/assistant", {
      method: "POST",
      body: { question: trimmed },
    });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setReply(result.data.reply);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {STARTERS.map((starter) => (
          <button
            key={starter}
            type="button"
            onClick={() => {
              setQuestion(starter);
              void ask(starter);
            }}
            disabled={loading}
            className="rounded-full border border-line bg-white/[0.02] px-3 py-1.5 text-left text-[0.72rem] text-muted transition-colors hover:border-brand/35 hover:text-ink disabled:opacity-50"
          >
            {starter}
          </button>
        ))}
      </div>
      <form onSubmit={onSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Sparkles className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-brand" aria-hidden />
          <input
            type="text"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={500}
            aria-label="Ask ORBIT a question"
            placeholder={`Ask about your money, ${userName.split(" ")[0]}…`}
            className="field-input pl-9"
            disabled={loading}
          />
        </div>
        <Button type="submit" size="md" loading={loading} disabled={loading || !question.trim()} aria-label="Ask ORBIT">
          {!loading ? <Send className="size-4" /> : null}
          <span className="hidden sm:inline">Ask</span>
        </Button>
      </form>
      {error ? (
        <InlineNote tone="negative">{error}</InlineNote>
      ) : null}
      {reply ? (
        <AssistantReplyView reply={reply} />
      ) : (
        <p className="text-xs leading-relaxed text-dim">
          Answers are calculated from your plan and recorded transactions by ORBIT&apos;s rules engine — no language model
          invents numbers.
        </p>
      )}
    </div>
  );
}
