import type { CommuteDetails, CommuteEstimate, TransportMode } from "./types";

export const DEFAULT_COMMUTE: CommuteDetails = {
  mode: "metro",
  officeDays: 22,
  dailyCost: 0,
  monthlyPass: 0,
  dailyDistance: 0,
  mileage: 45,
  fuelPrice: 105,
  parking: 0,
  tolls: 0,
  maintenance: 0,
  averageDailyFare: 0,
  otherMonthly: 0,
};

function n(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function normalizeCommute(input: Partial<CommuteDetails> | null | undefined): CommuteDetails {
  const source = input ?? {};
  const mode = (source.mode ?? DEFAULT_COMMUTE.mode) as TransportMode;
  return {
    mode,
    officeDays: Math.min(31, n(source.officeDays, DEFAULT_COMMUTE.officeDays)),
    dailyCost: n(source.dailyCost),
    monthlyPass: n(source.monthlyPass),
    dailyDistance: n(source.dailyDistance),
    mileage: n(source.mileage, DEFAULT_COMMUTE.mileage),
    fuelPrice: n(source.fuelPrice, DEFAULT_COMMUTE.fuelPrice),
    parking: n(source.parking),
    tolls: n(source.tolls),
    maintenance: n(source.maintenance),
    averageDailyFare: n(source.averageDailyFare),
    otherMonthly: n(source.otherMonthly),
  };
}

interface CommuteInput {
  transportMode: TransportMode;
  commute: Partial<CommuteDetails> | null | undefined;
  commuteMonthlyOverride: number | null | undefined;
}

/**
 * Estimates the monthly cost of commuting. Each mode has its own transparent
 * formula. A manual override replaces the calculated estimate — the two are
 * never added together.
 */
export function estimateCommute(input: CommuteInput): CommuteEstimate {
  const details = normalizeCommute(input.commute);
  const mode = input.transportMode ?? details.mode;
  const officeDays = details.officeDays;
  const lines: { label: string; amount: number }[] = [];

  switch (mode) {
    case "metro":
    case "public_transport":
    case "bus": {
      if (details.monthlyPass > 0) {
        lines.push({ label: "Monthly pass", amount: details.monthlyPass });
      } else if (details.dailyCost > 0 && officeDays > 0) {
        lines.push({ label: `Daily fare × ${officeDays} office days`, amount: details.dailyCost * officeDays });
      }
      break;
    }
    case "bike":
    case "car": {
      const fuel =
        details.mileage > 0 ? ((details.dailyDistance * officeDays) / details.mileage) * details.fuelPrice : 0;
      if (fuel > 0) lines.push({ label: `Fuel (${details.dailyDistance} km round trip × ${officeDays} days)`, amount: fuel });
      if (details.parking > 0) lines.push({ label: "Parking", amount: details.parking });
      if (details.tolls > 0) lines.push({ label: "Tolls", amount: details.tolls });
      if (details.maintenance > 0) lines.push({ label: "Maintenance & servicing", amount: details.maintenance });
      break;
    }
    case "cab": {
      if (details.averageDailyFare > 0 && officeDays > 0) {
        lines.push({ label: `Average fare × ${officeDays} office days`, amount: details.averageDailyFare * officeDays });
      }
      break;
    }
    case "walk":
      break;
    case "wfh": {
      if (details.otherMonthly > 0) lines.push({ label: "Work-related travel", amount: details.otherMonthly });
      break;
    }
    case "mixed": {
      if (details.otherMonthly > 0) lines.push({ label: "Combined monthly commute estimate", amount: details.otherMonthly });
      break;
    }
  }

  const calculated = Math.round(lines.reduce((total, line) => total + line.amount, 0));

  const override = input.commuteMonthlyOverride;
  const hasOverride = override !== null && override !== undefined && Number.isFinite(override) && override >= 0;

  if (hasOverride) {
    return {
      amount: Math.round(override),
      calculated,
      source: "manual",
      lines: [{ label: "Manual monthly override", amount: Math.round(override) }],
      explanation:
        calculated > 0
          ? `Using your manual override of ₹${Math.round(override).toLocaleString("en-IN")} instead of the calculated estimate of ₹${calculated.toLocaleString("en-IN")}. They are never added together.`
          : `Using your manual monthly figure. Update it any time in My Money.`,
    };
  }

  let explanation: string;
  switch (mode) {
    case "metro":
    case "public_transport":
    case "bus":
      explanation =
        details.monthlyPass > 0
          ? "Your monthly pass covers regular trips, so daily fares are not added on top."
          : officeDays > 0 && details.dailyCost > 0
            ? `Daily fare × ${officeDays} office days. Add a monthly pass instead if it costs less.`
            : "Add a daily fare or monthly pass to estimate this commute.";
      break;
    case "bike":
    case "car":
      explanation =
        "Fuel = round-trip km × office days ÷ mileage × fuel price, plus parking, tolls and monthly upkeep.";
      break;
    case "cab":
      explanation = "Average daily fare × office days per month.";
      break;
    case "walk":
      explanation = "Walking or cycling has no regular monthly commute cost.";
      break;
    case "wfh":
      explanation = "Only occasional work-related travel is included.";
      break;
    case "mixed":
      explanation = "Enter one combined monthly figure so your modes are not double counted.";
      break;
  }

  return { amount: calculated, calculated, source: "calculated", lines, explanation };
}
