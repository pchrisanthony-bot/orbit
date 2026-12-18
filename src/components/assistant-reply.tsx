"use client";

import Link from "next/link";
import { ArrowRight, Calculator, FlaskConical, Sparkles } from "lucide-react";
import type { AssistantReply } from "@/lib/assistant/engine";

/** Shared rendering for assistant answers (dashboard quick-ask + full page). */
export function AssistantReplyView({ reply }: { reply: AssistantReply }) {
  const computedEntries = Object.entries(reply.computed ?? {});
  return (
    <div className="anim-fade-up space-y-3">
      <div className="rounded-2xl border border-brand/20 bg-brand/[0.045] p-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand/15 text-brand">
            <Sparkles className="size-3.5" aria-hidden />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base leading-snug font-semibold text-ink">{reply.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{reply.answer}</p>
          </div>
        </div>

        {reply.detailLines.length > 0 ? (
          <ul className="mt-4 space-y-1.5 border-t border-line pt-3.5 text-xs leading-relaxed text-muted">
            {reply.detailLines.map((line, index) => (
              <li key={index} className="flex items-start gap-2">
                <span className="mt-[7px] size-1 shrink-0 rounded-full bg-brand/70" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {reply.href ? (
          <Link
            href={reply.href.url}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand transition-colors hover:text-cyan-200"
          >
            {reply.href.label} <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : null}
      </div>

      {computedEntries.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {computedEntries.slice(0, 8).map(([key, value]) => (
            <span
              key={key}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white/[0.02] px-2.5 py-1 font-mono text-[0.66rem] text-muted"
            >
              <Calculator className="size-3 text-dim" aria-hidden />
              {key.replace(/([A-Z])/g, " $1").toLowerCase()}: <span className="font-semibold text-ink">{String(value)}</span>
            </span>
          ))}
        </div>
      ) : null}

      {reply.disclaimer ? (
        <p className="flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-dim">
          <FlaskConical className="mt-0.5 size-3 shrink-0 text-amber" aria-hidden />
          {reply.disclaimer}
        </p>
      ) : null}
    </div>
  );
}
