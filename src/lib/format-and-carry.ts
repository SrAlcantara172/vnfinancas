const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const EUR = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "EUR" });

export function formatMoney(
  value: number,
  opts?: { hide?: boolean; currency?: "BRL" | "EUR"; rate?: number; showPlus?: boolean },
): string {
  if (opts?.hide) return opts.currency === "EUR" ? "€ •••••" : "R$ •••••";
  const n = Math.abs(value) < 0.005 || !Number.isFinite(value) ? 0 : value;
  const v = opts?.currency === "EUR" ? n / (opts.rate || 1) : n;
  const out = (opts?.currency === "EUR" ? EUR : BRL).format(v);
  return opts?.showPlus && n > 0 ? `+${out}` : out;
}

export function semanticAmountTone(v: number): "ok" | "bad" | "neutral" {
  return Math.abs(v) < 0.005 ? "neutral" : v > 0 ? "ok" : "bad";
}

export interface MonthBalanceAdjustment {
  month: string;
  manualOpeningBalance: number;
  note: string;
  autoOpeningSnapshot: number;
  updatedAt: string;
}
export interface MonthlyFlow {
  month: string;
  income: number;
  billsTotal: number;
  cardsTotal: number;
  transfersTotal: number;
}
export interface CarryOverResult {
  month: string;
  autoOpeningBalance: number;
  manualAdjustment: MonthBalanceAdjustment | null;
  openingBalance: number;
  income: number;
  expenses: number;
  transfers: number;
  freeBalance: number;
  accumulatedUntilHere: number;
}

export function computeCarryOverChain(
  flows: MonthlyFlow[],
  adj: Record<string, MonthBalanceAdjustment | undefined>,
  targetMonth: string,
): CarryOverResult {
  const map = new Map(flows.map((f) => [f.month, f]));
  const months = Array.from(new Set([...flows.map((f) => f.month), ...Object.keys(adj), targetMonth]))
    .filter((m) => /^\d{4}-\d{2}$/.test(m))
    .sort();
  let carry = 0;
  let res: CarryOverResult = {
    month: targetMonth, autoOpeningBalance: 0, manualAdjustment: null, openingBalance: 0,
    income: 0, expenses: 0, transfers: 0, freeBalance: 0, accumulatedUntilHere: 0,
  };
  for (const m of months) {
    const f = map.get(m) ?? { month: m, income: 0, billsTotal: 0, cardsTotal: 0, transfersTotal: 0 };
    const autoOpening = Math.round(carry * 100) / 100;
    const manual = adj[m] ?? null;
    const opening = manual ? Math.round(manual.manualOpeningBalance * 100) / 100 : autoOpening;
    const expenses = Math.round((f.billsTotal + f.cardsTotal) * 100) / 100;
    const transfers = Math.round(f.transfersTotal * 100) / 100;
    const free = Math.round((opening + f.income - expenses - transfers) * 100) / 100;
    carry = free;
    res = { month: m, autoOpeningBalance: autoOpening, manualAdjustment: manual, openingBalance: opening, income: f.income, expenses, transfers, freeBalance: free, accumulatedUntilHere: free };
    if (m === targetMonth) break;
  }
  return res;
}
