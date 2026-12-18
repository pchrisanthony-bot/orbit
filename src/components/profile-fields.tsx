"use client";

import { useId } from "react";
import { Bike, Bus, Car, Check, Footprints, Home, Info, Motorbike, TrainFront, Users } from "lucide-react";
import { Segmented, Select } from "@/components/ui";
import { cn, formatINR } from "@/lib/format";
import {
  HOUSING_TYPES,
  PREFERENCE_META,
  TRANSPORT_MODES,
  type BudgetCategoryKey,
} from "@/lib/constants";
import { estimateCommute } from "@/lib/engine/commute";
import type { FinancialProfile, TransportMode } from "@/lib/engine/types";

type Patch = (patch: Partial<FinancialProfile>) => void;

export function MoneyField({
  label,
  value,
  onChange,
  hint,
  optional,
  disabled,
  placeholder,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
  optional?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 flex items-center justify-between gap-2 text-[0.78rem] font-medium text-muted">
        <span>{label}</span>
        {optional ? <span className="text-[0.68rem] font-normal text-dim">optional</span> : null}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-dim">₹</span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          className="field-input num pl-8 font-medium disabled:cursor-not-allowed disabled:opacity-50"
          placeholder={placeholder ?? "0"}
          value={value === 0 ? "" : String(Math.round(value))}
          onChange={(event) => {
            const digits = event.target.value.replace(/[^\d]/g, "").slice(0, 10);
            onChange(digits === "" ? 0 : Math.min(9_999_999_999, Number(digits)));
          }}
        />
      </div>
      {hint ? <p className="mt-1.5 text-[0.72rem] leading-relaxed text-dim">{hint}</p> : null}
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  suffix,
  hint,
  step = 1,
  min = 0,
  max = 1000,
  integer = false,
  placeholder,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  hint?: string;
  step?: number;
  min?: number;
  max?: number;
  integer?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[0.78rem] font-medium text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode={integer ? "numeric" : "decimal"}
          step={step}
          min={min}
          max={max}
          className={cn("field-input num font-medium", suffix && "pr-12")}
          placeholder={placeholder ?? "0"}
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => {
            const parsed = Number(event.target.value);
            onChange(Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : 0);
          }}
        />
        {suffix ? (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-dim">{suffix}</span>
        ) : null}
      </div>
      {hint ? <p className="mt-1.5 text-[0.72rem] leading-relaxed text-dim">{hint}</p> : null}
    </div>
  );
}

function GroupNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-line bg-white/[0.02] px-3.5 py-2.5 text-xs leading-relaxed text-muted">
      <Info className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

// ── Income ─────────────────────────────────────────────────────────────────

export function IncomeFields({ value, onChange }: { value: FinancialProfile; onChange: Patch }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <MoneyField
        label="Monthly take-home pay"
        value={value.monthlyTakeHome}
        onChange={(monthlyTakeHome) => onChange({ monthlyTakeHome })}
        hint="Salary credited to your bank each month after tax and PF. This is the base of your plan."
      />
      <MoneyField
        label="Reliable additional income"
        value={value.additionalIncome}
        onChange={(additionalIncome) => onChange({ additionalIncome })}
        hint="Rent received, a steady side income or family support you can count on monthly."
        optional
      />
      <MoneyField
        label="Average variable pay"
        value={value.variableIncome}
        onChange={(variableIncome) => onChange({ variableIncome })}
        hint="Bonus, incentive or commission you sometimes get. Shown separately and never counted as spendable."
        optional
      />
      <MoneyField
        label="Annual CTC"
        value={value.annualCtc}
        onChange={(annualCtc) => onChange({ annualCtc })}
        hint="For reference only. Gross CTC is never treated as take-home income."
        optional
      />
      <div>
        <label htmlFor="income-type" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
          How predictable is your income?
        </label>
        <Select
          id="income-type"
          value={value.incomeType}
          onChange={(event) => onChange({ incomeType: event.target.value as FinancialProfile["incomeType"] })}
        >
          <option value="fixed">Fixed monthly salary</option>
          <option value="variable">Variable or commission-heavy</option>
          <option value="mixed">Mixed — salary plus variable</option>
        </Select>
      </div>
      <div>
        <label htmlFor="salary-date" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
          Usual salary credit date
        </label>
        <Select
          id="salary-date"
          value={value.salaryDate === null ? "none" : String(value.salaryDate)}
          onChange={(event) =>
            onChange({ salaryDate: event.target.value === "none" ? null : Number(event.target.value) })
          }
        >
          <option value="none">Not sure / varies</option>
          {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
            <option key={day} value={day}>
              Day {day} of the month
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}

// ── Housing & bills ────────────────────────────────────────────────────────

const HOUSING_ICONS = { with_family: Users, rented: Home, owned: Home } as const;

export function HousingFields({ value, onChange }: { value: FinancialProfile; onChange: Patch }) {
  const withFamily = value.housingType === "with_family";
  return (
    <div className="space-y-5">
      <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Housing type">
        {HOUSING_TYPES.map((option) => {
          const active = value.housingType === option.value;
          const Icon = HOUSING_ICONS[option.value];
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                if (option.value === "with_family") onChange({ housingType: option.value, rent: 0, maintenance: 0 });
                else onChange({ housingType: option.value });
              }}
              className={cn(
                "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-all",
                active ? "border-brand/45 bg-brand/[0.07]" : "border-line bg-white/[0.02] hover:border-line-strong",
              )}
            >
              <Icon className={cn("mt-0.5 size-4 shrink-0", active ? "text-brand" : "text-dim")} aria-hidden />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{option.label}</span>
                <span className="mt-0.5 block text-xs leading-snug text-muted">{option.description}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MoneyField
          label="Monthly rent"
          value={withFamily ? 0 : value.rent}
          onChange={(rent) => onChange({ rent })}
          disabled={withFamily}
          hint={withFamily ? "Not applicable when living with family." : undefined}
        />
        <MoneyField
          label="Society maintenance"
          value={withFamily ? 0 : value.maintenance}
          onChange={(maintenance) => onChange({ maintenance })}
          disabled={withFamily}
        />
        <MoneyField label="Electricity" value={value.electricity} onChange={(electricity) => onChange({ electricity })} />
        <MoneyField label="Water" value={value.water} onChange={(water) => onChange({ water })} />
        <MoneyField label="Internet & broadband" value={value.internet} onChange={(internet) => onChange({ internet })} />
        <MoneyField
          label="Household contribution"
          value={value.householdContribution}
          onChange={(householdContribution) => onChange({ householdContribution })}
          hint="Money you give toward family household expenses."
          optional
        />
        <MoneyField
          label="Property commitments"
          value={value.propertyCommitments}
          onChange={(propertyCommitments) => onChange({ propertyCommitments })}
          hint="Property tax, society charges or upkeep paid monthly."
          optional
        />
      </div>
    </div>
  );
}

// ── Food ───────────────────────────────────────────────────────────────────

export function FoodFields({ value, onChange }: { value: FinancialProfile; onChange: Patch }) {
  return (
    <div className="space-y-5">
      <GroupNote>
        Groceries, office meals and other essential food are must-pay costs and reduce your safe-to-spend. Eating out and
        food delivery are flexible lifestyle spending — they aren&apos;t subtracted again, but they shape how your
        budget is split.
      </GroupNote>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MoneyField label="Groceries & kitchen" value={value.groceries} onChange={(groceries) => onChange({ groceries })} />
        <MoneyField
          label="Office meals & canteen"
          value={value.officeMeals}
          onChange={(officeMeals) => onChange({ officeMeals })}
        />
        <MoneyField
          label="Other essential food"
          value={value.otherFood}
          onChange={(otherFood) => onChange({ otherFood })}
          hint="Milk, tiffin service, school meals."
          optional
        />
        <MoneyField
          label="Eating out (typical month)"
          value={value.eatingOut}
          onChange={(eatingOut) => onChange({ eatingOut })}
          hint="Restaurants, cafés and weekend meals."
        />
        <MoneyField
          label="Food delivery (typical month)"
          value={value.foodDelivery}
          onChange={(foodDelivery) => onChange({ foodDelivery })}
          hint="Online delivery orders."
        />
      </div>
    </div>
  );
}

// ── Commute ────────────────────────────────────────────────────────────────

const MODE_ICONS: Record<TransportMode, typeof TrainFront> = {
  metro: TrainFront,
  public_transport: Bus,
  bus: Bus,
  bike: Motorbike,
  car: Car,
  cab: Car,
  walk: Footprints,
  wfh: Home,
  mixed: Bike,
};

export function CommuteFields({ value, onChange }: { value: FinancialProfile; onChange: Patch }) {
  const mode = value.transportMode;
  const details = value.commute;
  const estimate = estimateCommute({
    transportMode: mode,
    commute: details,
    commuteMonthlyOverride: value.commuteMonthlyOverride,
  });

  const setMode = (nextMode: TransportMode) => onChange({ transportMode: nextMode, commute: { ...details, mode: nextMode } });
  const setDetail = (patch: Partial<FinancialProfile["commute"]>) => onChange({ commute: { ...details, ...patch } });

  const usesPass = mode === "metro" || mode === "public_transport" || mode === "bus";
  const usesVehicle = mode === "bike" || mode === "car";
  const usesCab = mode === "cab";
  const usesLump = mode === "wfh" || mode === "mixed";
  const noCost = mode === "walk";

  return (
    <div className="space-y-5">
      <GroupNote>
        Pick how you actually travel. ORBIT calculates a monthly estimate from fares, passes or fuel — and if you enter a
        manual override, it <span className="font-medium text-ink">replaces</span> the estimate rather than being added to it.
      </GroupNote>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9" role="radiogroup" aria-label="Commute mode">
        {TRANSPORT_MODES.map((option) => {
          const active = mode === option.value;
          const Icon = MODE_ICONS[option.value];
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={option.description}
              onClick={() => setMode(option.value)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-all",
                active ? "border-brand/50 bg-brand/[0.08] text-brand" : "border-line bg-white/[0.02] text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              <Icon className="size-4" aria-hidden />
              <span className="text-[0.7rem] leading-tight font-medium">{option.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {noCost ? (
          <p className="text-sm text-muted sm:col-span-2 lg:col-span-3">
            Walking or cycling has no regular monthly commute cost. Add a manual override if you also take the occasional
            cab or metro.
          </p>
        ) : null}

        {!noCost ? (
          <NumberField
            label="Office days per month"
            value={details.officeDays}
            onChange={(officeDays) => setDetail({ officeDays })}
            suffix="days"
            integer
            min={0}
            max={31}
          />
        ) : null}

        {usesPass ? (
          <>
            <MoneyField
              label="Daily fare (both ways)"
              value={details.dailyCost}
              onChange={(dailyCost) => setDetail({ dailyCost })}
              hint="Used only if you don't have a monthly pass."
            />
            <MoneyField
              label="Monthly pass cost"
              value={details.monthlyPass}
              onChange={(monthlyPass) => setDetail({ monthlyPass })}
              hint="If above zero, the pass replaces daily fares."
              optional
            />
          </>
        ) : null}

        {usesVehicle ? (
          <>
            <NumberField
              label="Round-trip distance"
              value={details.dailyDistance}
              onChange={(dailyDistance) => setDetail({ dailyDistance })}
              suffix="km"
              min={0}
              max={500}
            />
            <NumberField
              label="Mileage"
              value={details.mileage}
              onChange={(mileage) => setDetail({ mileage })}
              suffix="km/l"
              min={0}
              max={100}
            />
            <NumberField
              label="Fuel price"
              value={details.fuelPrice}
              onChange={(fuelPrice) => setDetail({ fuelPrice })}
              suffix="₹/L"
              min={0}
              max={500}
            />
            <MoneyField label="Parking" value={details.parking} onChange={(parking) => setDetail({ parking })} optional />
            <MoneyField label="Tolls" value={details.tolls} onChange={(tolls) => setDetail({ tolls })} optional />
            <MoneyField
              label="Maintenance & servicing"
              value={details.maintenance}
              onChange={(maintenance) => setDetail({ maintenance })}
              hint="Monthly set-aside for tyres, servicing and repairs."
              optional
            />
          </>
        ) : null}

        {usesCab ? (
          <NumberField
            label="Average daily fare (both ways)"
            value={details.averageDailyFare}
            onChange={(averageDailyFare) => setDetail({ averageDailyFare })}
            suffix="₹"
            min={0}
            max={100000}
          />
        ) : null}

        {usesLump ? (
          <MoneyField
            label={mode === "mixed" ? "Combined monthly commute" : "Work-related travel"}
            value={details.otherMonthly}
            onChange={(otherMonthly) => setDetail({ otherMonthly })}
            hint={
              mode === "mixed"
                ? "One combined monthly figure so your modes aren't double counted."
                : "Occasional cab, metro or fuel for work trips."
            }
          />
        ) : null}

        {!noCost ? (
          <MoneyField
            label="Manual monthly override"
            value={value.commuteMonthlyOverride ?? 0}
            onChange={(amount) => onChange({ commuteMonthlyOverride: amount === 0 ? null : amount })}
            hint="Leave blank to use the estimate. A value here replaces it."
            optional
          />
        ) : null}
      </div>

      <div className="rounded-2xl border border-brand/20 bg-brand/[0.045] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-brand uppercase">
            {estimate.source === "manual" ? "Commute used in your plan (manual override)" : "Estimated commute in your plan"}
          </span>
          <span className="font-display num text-2xl font-semibold text-ink">{formatINR(estimate.amount)}<span className="ml-1 text-sm font-normal text-muted">/month</span></span>
        </div>
        {estimate.lines.length > 0 && estimate.source !== "manual" ? (
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
            {estimate.lines.map((line) => (
              <span key={line.label}>
                {line.label}: <span className="num font-medium text-ink">{formatINR(line.amount)}</span>
              </span>
            ))}
          </div>
        ) : estimate.source === "manual" && estimate.calculated > 0 ? (
          <p className="mt-2 text-xs text-muted">
            Your override replaces the calculated estimate of {formatINR(estimate.calculated)} — they are never added together.
          </p>
        ) : null}
        <p className="mt-2.5 text-xs leading-relaxed text-muted">{estimate.explanation}</p>
      </div>
    </div>
  );
}

// ── Debt & other commitments ───────────────────────────────────────────────

export function DebtFields({ value, onChange }: { value: FinancialProfile; onChange: Patch }) {
  return (
    <div className="space-y-5">
      <GroupNote>EMIs and credit-card payments are paid before lifestyle spending, so they reduce your safe-to-spend.</GroupNote>
      <p className="text-xs font-semibold tracking-wide text-dim uppercase">Loan & card EMIs</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MoneyField label="Home loan EMI" value={value.homeLoanEmi} onChange={(homeLoanEmi) => onChange({ homeLoanEmi })} optional />
        <MoneyField label="Personal loan EMI" value={value.personalLoanEmi} onChange={(personalLoanEmi) => onChange({ personalLoanEmi })} optional />
        <MoneyField label="Vehicle loan EMI" value={value.vehicleLoanEmi} onChange={(vehicleLoanEmi) => onChange({ vehicleLoanEmi })} optional />
        <MoneyField label="Education loan EMI" value={value.educationLoanEmi} onChange={(educationLoanEmi) => onChange({ educationLoanEmi })} optional />
        <MoneyField
          label="Credit card payment"
          value={value.creditCardPayment}
          onChange={(creditCardPayment) => onChange({ creditCardPayment })}
          hint="The amount you actually pay monthly, not the minimum due."
          optional
        />
        <MoneyField label="Other EMIs" value={value.otherDebtEmi} onChange={(otherDebtEmi) => onChange({ otherDebtEmi })} optional />
      </div>
      <p className="text-xs font-semibold tracking-wide text-dim uppercase">Protection & other essentials</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MoneyField
          label="Insurance premiums"
          value={value.insurance}
          onChange={(insurance) => onChange({ insurance })}
          hint="Health, term and vehicle premiums paid monthly."
          optional
        />
        <MoneyField
          label="Other essential costs"
          value={value.otherEssential}
          onChange={(otherEssential) => onChange({ otherEssential })}
          hint="Household help, medicines, childcare, subscriptions you can't pause."
          optional
        />
      </div>
    </div>
  );
}

// ── Lifestyle ──────────────────────────────────────────────────────────────

export function LifestyleFields({ value, onChange }: { value: FinancialProfile; onChange: Patch }) {
  return (
    <div className="space-y-5">
      <GroupNote>
        These are typical monthly amounts, not fixed bills. ORBIT blends them with your money preference to suggest how
        your safe-to-spend pool is split across flexible categories. They are not subtracted again from safe-to-spend.
      </GroupNote>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MoneyField label="Clothing & apparel" value={value.clothing} onChange={(clothing) => onChange({ clothing })} />
        <MoneyField
          label="General shopping"
          value={value.shopping}
          onChange={(shopping) => onChange({ shopping })}
          hint="Electronics, home and footwear combined — ORBIT splits it across those budgets."
        />
        <MoneyField label="Grooming & personal care" value={value.grooming} onChange={(grooming) => onChange({ grooming })} />
        <MoneyField label="Entertainment & events" value={value.entertainment} onChange={(entertainment) => onChange({ entertainment })} />
        <MoneyField
          label="Subscriptions & memberships"
          value={value.subscriptions}
          onChange={(subscriptions) => onChange({ subscriptions })}
          hint="Streaming, music, cloud storage, apps."
        />
        <MoneyField label="Fitness" value={value.fitness} onChange={(fitness) => onChange({ fitness })} />
        <MoneyField label="Hobbies" value={value.hobbies} onChange={(hobbies) => onChange({ hobbies })} />
        <MoneyField
          label="Travel & trips (monthly average)"
          value={value.travel}
          onChange={(travel) => onChange({ travel })}
          hint="Spread annual trips across the year."
        />
        <MoneyField label="Other lifestyle" value={value.otherLifestyle} onChange={(otherLifestyle) => onChange({ otherLifestyle })} optional />
      </div>
    </div>
  );
}

// ── Savings & safety ───────────────────────────────────────────────────────

export function SavingsFields({ value, onChange }: { value: FinancialProfile; onChange: Patch }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="mb-1 text-xs font-semibold tracking-wide text-dim uppercase">Savings target & buffer</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="mb-1.5 block text-[0.78rem] font-medium text-muted">How do you want to set your savings target?</label>
            <Segmented
              options={[
                { value: "percent", label: "% of income" },
                { value: "amount", label: "Fixed ₹ amount" },
              ]}
              value={value.savingsMode}
              onChange={(savingsMode) => onChange({ savingsMode })}
              ariaLabel="Savings target mode"
            />
            <p className="mt-1.5 text-[0.72rem] leading-relaxed text-dim">
              {value.savingsMode === "percent"
                ? "A share of reliable income (take-home + additional income) is reserved before lifestyle spending."
                : "A fixed rupee amount is reserved each month before lifestyle spending."}
            </p>
          </div>
          {value.savingsMode === "percent" ? (
            <NumberField
              label="Savings target"
              value={value.savingsValue}
              onChange={(savingsValue) => onChange({ savingsValue })}
              suffix="%"
              step={1}
              max={100}
              hint="15% is a common starting point."
            />
          ) : (
            <MoneyField
              label="Monthly savings target"
              value={value.savingsValue}
              onChange={(savingsValue) => onChange({ savingsValue })}
              hint="Reserved every month before lifestyle spending."
            />
          )}
          <MoneyField
            label="Safety buffer"
            value={value.safetyBuffer}
            onChange={(safetyBuffer) => onChange({ safetyBuffer })}
            hint="Extra cash kept unspent each month for surprises."
          />
          <MoneyField
            label="Monthly emergency-fund contribution"
            value={value.monthlyEmergencyContribution}
            onChange={(monthlyEmergencyContribution) => onChange({ monthlyEmergencyContribution })}
            hint="Added to your planned savings if it's higher than your target share."
          />
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-[0.78rem] font-medium text-muted">Emergency fund target</label>
            <Segmented
              options={[
                { value: "3", label: "3 months of essentials" },
                { value: "6", label: "6 months" },
                { value: "12", label: "12 months" },
              ]}
              value={String(value.emergencyTargetMonths)}
              onChange={(next) => onChange({ emergencyTargetMonths: Number(next) as FinancialProfile["emergencyTargetMonths"] })}
              ariaLabel="Emergency fund target months"
            />
          </div>
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold tracking-wide text-dim uppercase">What you already hold</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MoneyField label="Savings account balance" value={value.savingsAccount} onChange={(savingsAccount) => onChange({ savingsAccount })} optional />
          <MoneyField
            label="Emergency fund"
            value={value.emergencyFund}
            onChange={(emergencyFund) => onChange({ emergencyFund })}
            hint="Kept separate — never counted as spendable."
            optional
          />
          <MoneyField label="Fixed deposits" value={value.fixedDeposits} onChange={(fixedDeposits) => onChange({ fixedDeposits })} optional />
          <MoneyField
            label="Investments (current value)"
            value={value.investments}
            onChange={(investments) => onChange({ investments })}
            hint="Mutual funds, stocks, PPF, EPF, gold — for your overview only."
            optional
          />
        </div>
      </div>
    </div>
  );
}

// ── Preferences ────────────────────────────────────────────────────────────

export function PreferenceFields({ value, onChange }: { value: FinancialProfile; onChange: Patch }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-[0.78rem] font-medium text-muted">What best describes your money style?</p>
        <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Money preference">
          {(["saver", "balanced", "lifestyle"] as const).map((key) => {
            const meta = PREFERENCE_META[key];
            const active = value.preference === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ preference: key })}
                className={cn(
                  "relative rounded-2xl border p-4 text-left transition-all",
                  active ? "border-brand/50 bg-brand/[0.07]" : "border-line bg-white/[0.02] hover:border-line-strong",
                )}
              >
                {active ? (
                  <span className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-brand text-navy-950">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                ) : null}
                <span className="block text-sm font-semibold" style={{ color: active ? meta.color : undefined }}>
                  {meta.label}
                </span>
                <span className="mt-1 block text-xs font-medium text-ink/80">{meta.tagline}</span>
                <span className="mt-2 block text-xs leading-relaxed text-muted">{meta.description}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="travel-importance" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
            How much do travel and experiences matter to you? ({value.travelImportance}/5)
          </label>
          <input
            id="travel-importance"
            type="range"
            min={1}
            max={5}
            step={1}
            value={value.travelImportance}
            onChange={(event) => onChange({ travelImportance: Number(event.target.value) })}
            className="w-full accent-[#67E8F9]"
          />
          <p className="mt-1.5 text-[0.72rem] text-dim">Noted in your plan profile and used as a reference for your Travel budget.</p>
        </div>
        <div>
          <label htmlFor="risk-comfort" className="mb-1.5 block text-[0.78rem] font-medium text-muted">
            Comfort with investment ups and downs
          </label>
          <Select
            id="risk-comfort"
            value={value.riskComfort}
            onChange={(event) => onChange({ riskComfort: event.target.value as FinancialProfile["riskComfort"] })}
          >
            <option value="unsure">Not sure yet</option>
            <option value="low">Low — I prefer stability</option>
            <option value="medium">Medium — some ups and downs are fine</option>
            <option value="high">High — I can stay invested through drops</option>
          </Select>
          <p className="mt-1.5 text-[0.72rem] leading-relaxed text-dim">
            Used only for educational content in Goals &amp; Savings. ORBIT does not recommend specific investments.
          </p>
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white/[0.02] p-3.5 sm:col-span-2">
          <input
            type="checkbox"
            checked={value.bigPurchasePlanned}
            onChange={(event) => onChange({ bigPurchasePlanned: event.target.checked })}
            className="mt-0.5 size-4 accent-[#67E8F9]"
          />
          <span>
            <span className="block text-sm font-medium text-ink">I&apos;m planning a big purchase in the next 12 months</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted">
              Like a phone, laptop, trip or vehicle. ORBIT will show over-budget items as things to save toward rather than
              things to buy now.
            </span>
          </span>
        </label>
      </div>
    </div>
  );
}

export type { BudgetCategoryKey };
