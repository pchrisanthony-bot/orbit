"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, CornerDownLeft, MessageCircleQuestion, Send, ShieldCheck, Sparkles, User } from "lucide-react";
import { AssistantReplyView } from "@/components/assistant-reply";
import { Button, Card, InlineNote } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { AssistantReply } from "@/lib/assistant/engine";

const STARTERS = [
  "How much can I spend this weekend?",
  "Can I afford a ₹20,000 phone?",
  "Can I increase my clothing budget by ₹1,500?",
  "Which expenses increased this month?",
  "Should I wait before buying the Auralis Halo headphones?",
  "How much should I save every month for a holiday?",
  "What if my salary increases by ₹10,000?",
  "How is my emergency fund looking?",
];

interface Turn {
  id: number;
  question: string;
  reply: AssistantReply | null;
  error?: string;
}

export function AssistantChat({ userName }: { userName: string }) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement | null>(null);
  const first = userName.split(" ")[0];

  useEffect(() => {
    if (turns.length > 0) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [turns.length, loading]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    const id = nextId.current++;
    setError(null);
    setQuestion("");
    setTurns((current) => [...current, { id, question: trimmed, reply: null }]);
    setLoading(true);
    const result = await api<{ reply: AssistantReply }>("/api/assistant", {
      method: "POST",
      body: { question: trimmed },
    });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, error: result.error } : turn)));
      return;
    }
    setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, reply: result.data.reply } : turn)));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <Card className="flex min-h-[560px] flex-col overflow-hidden">
        {/* Transcript */}
        <div className="thin-scroll flex-1 space-y-5 overflow-y-auto p-5 sm:p-6" aria-live="polite">
          {turns.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-6 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl border border-brand/25 bg-brand/[0.08] text-brand">
                <Sparkles className="size-6" aria-hidden />
              </div>
              <h2 className="font-display mt-4 text-xl font-semibold text-ink">Hi {first}, what do you want to know?</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                Ask about your safe-to-spend, a budget change, a goal, this month&apos;s spending or any product in the demo
                catalogue. Every answer is calculated from your actual ORBIT data.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTERS.slice(0, 4).map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => void ask(starter)}
                    className="rounded-full border border-line-strong bg-white/[0.02] px-3 py-1.5 text-xs text-muted transition-colors hover:border-brand/40 hover:text-ink"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn) => (
              <div key={turn.id} className="space-y-3">
                <div className="flex items-start justify-end gap-2.5">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-brand/25 bg-brand/[0.1] px-4 py-2.5 text-sm leading-relaxed text-ink">
                    {turn.question}
                  </div>
                  <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-line bg-white/[0.03] text-muted">
                    <User className="size-3.5" aria-hidden />
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand/10 text-brand">
                    <Bot className="size-3.5" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    {turn.reply ? (
                      <AssistantReplyView reply={turn.reply} />
                    ) : turn.error ? (
                      <InlineNote tone="negative">{turn.error}</InlineNote>
                    ) : (
                      <div className="flex items-center gap-2 rounded-2xl border border-line bg-white/[0.02] px-4 py-3 text-xs text-muted">
                        <span className="pulse-dot inline-block size-2 rounded-full bg-brand" />
                        Working through your plan…
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="border-t border-line bg-navy-900/40 p-4 sm:p-5">
          {turns.length > 0 ? (
            <div className="thin-scroll mb-3 flex gap-1.5 overflow-x-auto pb-1">
              {STARTERS.filter((starter) => !turns.some((turn) => turn.question === starter)).slice(0, 5).map((starter) => (
                <button
                  key={starter}
                  type="button"
                  disabled={loading}
                  onClick={() => void ask(starter)}
                  className="shrink-0 rounded-full border border-line bg-white/[0.02] px-2.5 py-1 text-[0.7rem] text-muted transition-colors hover:border-brand/40 hover:text-ink disabled:opacity-50"
                >
                  {starter}
                </button>
              ))}
            </div>
          ) : null}
          <form onSubmit={onSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <MessageCircleQuestion className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-dim" aria-hidden />
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                maxLength={500}
                aria-label="Ask ORBIT a question"
                placeholder="Ask about your budget, goals, spending or a product…"
                className="field-input pl-9"
                disabled={loading}
              />
            </div>
            <Button type="submit" size="md" loading={loading} disabled={loading || !question.trim()}>
              {!loading ? <Send className="size-4" /> : null}
              <span className="hidden sm:inline">Ask</span>
            </Button>
          </form>
          {error ? (
            <p role="alert" className="mt-2 text-xs text-coral">
              {error}
            </p>
          ) : null}
          <p className="mt-2 flex items-center gap-1.5 text-[0.68rem] text-dim">
            <CornerDownLeft className="size-3" aria-hidden /> Answers are deterministic and generated from your plan and recorded
            transactions — no external AI model is called.
          </p>
        </div>
      </Card>

      <aside className="space-y-4">
        <Card className="p-5">
          <p className="text-[0.68rem] font-semibold tracking-[0.16em] text-brand uppercase">Try asking</p>
          <div className="mt-3 flex flex-col gap-1.5">
            {STARTERS.map((starter) => (
              <button
                key={starter}
                type="button"
                disabled={loading}
                onClick={() => void ask(starter)}
                className="rounded-xl border border-line bg-white/[0.02] px-3 py-2 text-left text-xs leading-relaxed text-muted transition-colors hover:border-brand/35 hover:text-ink disabled:opacity-50"
              >
                {starter}
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <ShieldCheck className="size-4 text-mint" /> How ORBIT answers
          </p>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
            <li>· Safe-to-spend and budget questions use your current saved plan.</li>
            <li>· Affordability answers respect remaining category budgets and never treat savings or your emergency fund as spendable.</li>
            <li>· Price questions use the simulated demo catalogue and rule-based price recommendations.</li>
            <li>· Product names and prices you see are fictional demo data, clearly labelled.</li>
          </ul>
          <InlineNote tone="neutral" className="mt-3 text-[0.68rem]">
            ORBIT provides general planning calculations, not investment, tax or credit advice.
          </InlineNote>
        </Card>
      </aside>
    </div>
  );
}
