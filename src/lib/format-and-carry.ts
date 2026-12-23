const BRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const EUR = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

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

export interface BalanceAnchorConfig {
  startMonth: string; // YYYY-MM ("Começar a contar o saldo a partir de")
  openingBalance: number; // Saldo inicial nesse mês (em BRL)
  updatedAt: string;
}

export interface MonthBalanceAdjustment {
  month: string; // YYYY-MM
  manualOpeningBalance: number; // em BRL
  note: string;
  autoOpeningSnapshot: number;
  updatedAt: string;
}

export interface MonthlyBalanceFlow {
  month: string; // YYYY-MM
  // Realizado (só o que já foi pago/enviado/recebido)
  realizedIncome: number;
  realizedBills: number;
  realizedCards: number;
  realizedTransfers: number;
  // Projetado (inclui pendentes, fora metas/reserva/benefício)
  projectedIncome: number;
  projectedBills: number;
  projectedCards: number;
  projectedTransfers: number;
}

export interface CarryOverMonthResult {
  month: string;
  startMonth: string;
  beforeStartMonth: boolean;
  isStartMonth: boolean;
  autoOpeningBalance: number;
  manualAdjustment: MonthBalanceAdjustment | null;
  openingBalance: number; // "Saldo que veio do mês passado" (ou saldo inicial no mês base)
  realizedIncome: number;
  realizedOut: number;
  currentFreeBalance: number; // Saldo livre atual (realizado)
  projectedIncome: number;
  projectedOut: number;
  projectedFreeBalance: number; // Saldo projetado do mês
  accumulatedUntilHere: number; // Igual ao saldo livre atual acumulado até o mês
}

function isMonth(m: string): boolean {
  return /^\d{4}-\d{2}$/.test(m);
}

function sortMonths(months: string[]): string[] {
  return Array.from(new Set(months.filter(isMonth))).sort();
}

export function detectDefaultStartMonth(
  incomeMonths: string[],
  fallbackMonth: string,
): string {
  const valid = sortMonths(incomeMonths);
  return valid[0] ?? (isMonth(fallbackMonth) ? fallbackMonth : "2026-12");
}

/**
 * Cálculo idempotente e determinístico:
 * - Meses anteriores a startMonth não entram no saldo anterior.
 * - No startMonth, o saldo anterior é anchor.openingBalance (ou ajuste manual se existir).
 * - A partir de startMonth, o saldo realizado do mês vira o "Saldo que veio do mês passado" do mês seguinte.
 * - Metas, reservas e benefícios ficam fora daqui para não contar duas vezes.
 */
export function computeCarryOverChain(
  flows: MonthlyBalanceFlow[],
  anchor: BalanceAnchorConfig,
  adjustmentsByMonth: Record<string, MonthBalanceAdjustment | undefined>,
  targetMonth: string,
): CarryOverMonthResult {
  const flowMap = new Map<string, MonthlyBalanceFlow>();
  for (const f of flows) flowMap.set(f.month, f);

  const startMonth = isMonth(anchor.startMonth) ? anchor.startMonth : targetMonth;
  const allMonths = sortMonths([
    ...flows.map((f) => f.month),
    ...Object.keys(adjustmentsByMonth),
    startMonth,
    targetMonth,
  ]);

  let runningRealizedCarry = 0;
  let hasStarted = false;

  let result: CarryOverMonthResult = {
    month: targetMonth,
    startMonth,
    beforeStartMonth: targetMonth < startMonth,
    isStartMonth: targetMonth === startMonth,
    autoOpeningBalance: 0,
    manualAdjustment: null,
    openingBalance: 0,
    realizedIncome: 0,
    realizedOut: 0,
    currentFreeBalance: 0,
    projectedIncome: 0,
    projectedOut: 0,
    projectedFreeBalance: 0,
    accumulatedUntilHere: 0,
  };

  for (const m of allMonths) {
    const f = flowMap.get(m) ?? {
      month: m,
      realizedIncome: 0,
      realizedBills: 0,
      realizedCards: 0,
      realizedTransfers: 0,
      projectedIncome: 0,
      projectedBills: 0,
      projectedCards: 0,
      projectedTransfers: 0,
    };

    const realizedOut = Math.round((f.realizedBills + f.realizedCards + f.realizedTransfers) * 100) / 100;
    const projectedOut = Math.round((f.projectedBills + f.projectedCards + f.projectedTransfers) * 100) / 100;

    if (m < startMonth) {
      if (m === targetMonth) {
        const currentFree = Math.round((f.realizedIncome - realizedOut) * 100) / 100;
        const projectedFree = Math.round((f.projectedIncome - projectedOut) * 100) / 100;
        result = {
          month: m,
          startMonth,
          beforeStartMonth: true,
          isStartMonth: false,
          autoOpeningBalance: 0,
          manualAdjustment: null,
          openingBalance: 0,
          realizedIncome: f.realizedIncome,
          realizedOut,
          currentFreeBalance: currentFree,
          projectedIncome: f.projectedIncome,
          projectedOut,
          projectedFreeBalance: projectedFree,
          accumulatedUntilHere: 0,
        };
        break;
      }
      continue;
    }

    const isStart = m === startMonth && !hasStarted;
    const autoOpening = isStart
      ? Math.round((anchor.openingBalance || 0) * 100) / 100
      : Math.round(runningRealizedCarry * 100) / 100;

    const manual = adjustmentsByMonth[m] ?? null;
    const opening = manual ? Math.round(manual.manualOpeningBalance * 100) / 100 : autoOpening;

    const currentFree = Math.round((opening + f.realizedIncome - realizedOut) * 100) / 100;
    const projectedFree = Math.round((opening + f.projectedIncome - projectedOut) * 100) / 100;

    runningRealizedCarry = currentFree;
    hasStarted = true;

    if (m === targetMonth) {
      result = {
        month: m,
        startMonth,
        beforeStartMonth: false,
        isStartMonth: m === startMonth,
        autoOpeningBalance: autoOpening,
        manualAdjustment: manual,
        openingBalance: opening,
        realizedIncome: f.realizedIncome,
        realizedOut,
        currentFreeBalance: currentFree,
        projectedIncome: f.projectedIncome,
        projectedOut,
        projectedFreeBalance: projectedFree,
        accumulatedUntilHere: currentFree,
      };
      break;
    }
  }

  return result;
}