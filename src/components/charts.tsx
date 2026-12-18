"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatINR } from "@/lib/format";

/**
 * Recharts measures DOM width on mount, so every chart waits for the client
 * before rendering. Parents give the wrapper a fixed height.
 */
function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

function ChartSkeleton() {
  return <div className="skeleton h-full w-full" aria-hidden />;
}

const TOOLTIP_STYLE = {
  background: "#0d1830",
  border: "1px solid rgba(148,168,196,0.28)",
  borderRadius: 12,
  fontSize: 12,
  color: "#F4F7FC",
  boxShadow: "0 18px 40px -18px rgba(0,0,0,0.75)",
  padding: "8px 12px",
} as const;

// ── Donut ───────────────────────────────────────────────────────────────────

export interface DonutDatum {
  name: string;
  value: number;
  color: string;
}

export function AllocationDonut({
  data,
  centerLabel,
  centerValue,
  height = 240,
}: {
  data: DonutDatum[];
  centerLabel?: string;
  centerValue?: string;
  height?: number;
}) {
  const mounted = useMounted();
  const positive = data.filter((item) => item.value > 0);

  return (
    <div className="relative w-full" style={{ height }}>
      {!mounted ? (
        <ChartSkeleton />
      ) : positive.length === 0 ? (
        <div className="flex h-full items-center justify-center text-xs text-dim">Nothing to allocate yet</div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={positive}
                dataKey="value"
                nameKey="name"
                innerRadius="64%"
                outerRadius="92%"
                paddingAngle={2}
                stroke="none"
                startAngle={90}
                endAngle={-270}
                isAnimationActive={false}
              >
                {positive.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                itemStyle={{ color: "#F4F7FC" }}
                formatter={(value: unknown, name: unknown) => [formatINR(Number(value)), String(name)]}
              />
            </PieChart>
          </ResponsiveContainer>
          {centerValue ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display num text-2xl font-semibold text-ink">{centerValue}</span>
              {centerLabel ? <span className="mt-0.5 max-w-[7rem] text-[0.65rem] leading-tight text-muted">{centerLabel}</span> : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

// ── Price history area chart ─────────────────────────────────────────────────

export interface PricePointDatum {
  date: string;
  label: string;
  price: number;
}

export function PriceHistoryChart({
  points,
  median,
  targetPrice,
  height = 260,
  color = "#67E8F9",
}: {
  points: PricePointDatum[];
  median?: number | null;
  targetPrice?: number | null;
  height?: number;
  color?: string;
}) {
  const mounted = useMounted();
  if (points.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-line-strong text-xs text-dim" style={{ height }}>
        No recorded observations in this window yet.
      </div>
    );
  }
  if (!mounted) {
    return (
      <div style={{ height }}>
        <ChartSkeleton />
      </div>
    );
  }
  const prices = points.map((point) => point.price);
  const min = Math.min(...prices, ...(median ? [median] : []));
  const max = Math.max(...prices, ...(median ? [median] : []));
  const pad = Math.max(20, (max - min) * 0.12);

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="orbit-price-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.32} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(148,168,196,0.1)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: "#8497b5", fontSize: 11 }} />
          <YAxis
            domain={[Math.floor(min - pad), Math.ceil(max + pad)]}
            tickLine={false}
            axisLine={false}
            width={58}
            tick={{ fill: "#8497b5", fontSize: 11 }}
            tickFormatter={(value: number) => `₹${Number(value).toLocaleString("en-IN")}`}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelStyle={{ color: "#94A8C4", marginBottom: 2 }}
            itemStyle={{ color: "#F4F7FC" }}
            formatter={(value: unknown) => [formatINR(Number(value)), "Recorded price"]}
          />
          {median && median > 0 ? (
            <ReferenceLine
              y={median}
              stroke="#F5B942"
              strokeDasharray="5 4"
              label={{ value: `Median ${formatINR(median)}`, fill: "#F5B942", fontSize: 10, position: "insideTopRight" }}
            />
          ) : null}
          {targetPrice && targetPrice > 0 ? (
            <ReferenceLine
              y={targetPrice}
              stroke="#39D5B5"
              strokeDasharray="3 3"
              label={{ value: `Target ${formatINR(targetPrice)}`, fill: "#39D5B5", fontSize: 10, position: "insideBottomRight" }}
            />
          ) : null}
          <Area
            type="monotone"
            dataKey="price"
            stroke={color}
            strokeWidth={2}
            fill="url(#orbit-price-fill)"
            dot={false}
            activeDot={{ r: 4, fill: color, stroke: "#080E1D", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── Planned vs actual bars ──────────────────────────────────────────────────

export interface PlanActualDatum {
  label: string;
  planned: number;
  actual: number;
}

export function PlanVsActualChart({ data, height = 280 }: { data: PlanActualDatum[]; height?: number }) {
  const mounted = useMounted();
  const compact = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;

  if (!mounted) {
    return (
      <div style={{ height }}>
        <ChartSkeleton />
      </div>
    );
  }
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={4}>
          <CartesianGrid stroke="rgba(148,168,196,0.1)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} tick={{ fill: "#8497b5", fontSize: 10 }} />
          <YAxis tickLine={false} axisLine={false} width={64} tick={{ fill: "#8497b5", fontSize: 11 }} tickFormatter={(value: number) => `₹${Number(value).toLocaleString("en-IN")}`} />
          <Tooltip
            cursor={{ fill: "rgba(148,168,196,0.06)" }}
            contentStyle={TOOLTIP_STYLE}
            labelStyle={{ color: "#94A8C4", marginBottom: 2 }}
            formatter={(value: unknown, name: unknown) => [formatINR(Number(value)), name === "planned" ? "Planned" : "Actual"]}
          />
          <Bar dataKey="planned" fill="rgba(148,168,196,0.32)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="actual" fill="#67E8F9" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.7rem] text-muted">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-3 rounded-sm"
            style={{
              background: item.dashed ? "transparent" : item.color,
              borderTop: item.dashed ? `2px dashed ${item.color}` : undefined,
            }}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function ChartShell({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}
