import {
  detectDefaultStartMonth,
  type BalanceAnchorConfig,
  type MonthBalanceAdjustment,
} from "./format-and-carry";

const ANCHOR_KEY = "vnfinancas:balance-anchor:v1";
const ADJUSTMENTS_KEY = "vnfinancas:month-carry-adjustments:v1";

export function loadBalanceAnchor(incomeMonths: string[], fallbackMonth: string): BalanceAnchorConfig {
  const defaultStart = detectDefaultStartMonth(incomeMonths, fallbackMonth);
  if (typeof window === "undefined") {
    return { startMonth: defaultStart, openingBalance: 0, updatedAt: new Date(0).toISOString() };
  }
  try {
    const raw = window.localStorage.getItem(ANCHOR_KEY);
    if (!raw) return { startMonth: defaultStart, openingBalance: 0, updatedAt: new Date(0).toISOString() };
    const parsed = JSON.parse(raw) as Partial<BalanceAnchorConfig>;
    if (parsed && typeof parsed.startMonth === "string" && /^\d{4}-\d{2}$/.test(parsed.startMonth)) {
      return {
        startMonth: parsed.startMonth,
        openingBalance: Number.isFinite(Number(parsed.openingBalance)) ? Number(parsed.openingBalance) : 0,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      };
    }
  } catch {}
  return { startMonth: defaultStart, openingBalance: 0, updatedAt: new Date(0).toISOString() };
}

export function saveBalanceAnchor(anchor: BalanceAnchorConfig): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(ANCHOR_KEY, JSON.stringify(anchor)); } catch {}
}

export function loadBalanceAdjustments(): Record<string, MonthBalanceAdjustment> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ADJUSTMENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, MonthBalanceAdjustment>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch { return {}; }
}

export function saveBalanceAdjustments(map: Record<string, MonthBalanceAdjustment>): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(ADJUSTMENTS_KEY, JSON.stringify(map)); } catch {}
}
