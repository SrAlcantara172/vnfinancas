import { addMonths, monthLabel, summary, type Data } from "@/lib/vn-store";

export type CarryoverSettings = {
  baseMonth: string;
  manualOpeningByMonth: Record<string, number>;
};

export const CARRYOVER_STORAGE_KEY = "vnfinancas:carryover:v1";

export function loadCarryoverSettings(): CarryoverSettings {
  if (typeof window === "undefined") return { baseMonth: "2026-12", manualOpeningByMonth: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(CARRYOVER_STORAGE_KEY) || "null");
    if (!raw || typeof raw !== "object") return { baseMonth: "2026-12", manualOpeningByMonth: {} };
    const baseMonth = typeof raw.baseMonth === "string" && /^\d{4}-\d{2}$/.test(raw.baseMonth) ? raw.baseMonth : "2026-12";
    const manualOpeningByMonth: Record<string, number> = {};
    if (raw.manualOpeningByMonth && typeof raw.manualOpeningByMonth === "object") {
      for (const [k, v] of Object.entries(raw.manualOpeningByMonth)) {
        const n = Number(v);
        if (/^\d{4}-\d{2}$/.test(k) && Number.isFinite(n)) manualOpeningByMonth[k] = Math.round(n * 100) / 100;
      }
    }
    return { baseMonth, manualOpeningByMonth };
  } catch {
    return { baseMonth: "2026-12", manualOpeningByMonth: {} };
  }
}

export function saveCarryoverSettings(next: CarryoverSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CARRYOVER_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export type MonthCarryoverResult = {
  month: string;
  prevMonth: string;
  prevMonthLabel: string;
  currentMonthResult: number;
  carriedFromPrev: number;
  manualAdjustment: number;
  freeTotal: number;
  hasPrevBalance: boolean;
};

export function computeMonthCarryover(
  data: Data,
  targetMonth: string,
  settings: CarryoverSettings,
): MonthCarryoverResult {
  const prevMonth = addMonths(targetMonth, -1);
  const prevMonthLabel = monthLabel(prevMonth);
  const currentMonthResult = Math.round(summary(data, targetMonth).free * 100) / 100;
  const manualAdjustment = Math.round((settings.manualOpeningByMonth[targetMonth] ?? 0) * 100) / 100;

  if (targetMonth <= settings.baseMonth) {
    const carriedFromPrev = manualAdjustment;
    return {
      month: targetMonth,
      prevMonth,
      prevMonthLabel,
      currentMonthResult,
      carriedFromPrev,
      manualAdjustment,
      freeTotal: Math.round((carriedFromPrev + currentMonthResult) * 100) / 100,
      hasPrevBalance: Math.abs(carriedFromPrev) >= 0.01,
    };
  }

  let running = Math.round(summary(data, settings.baseMonth).free * 100) / 100;
  let cursor = addMonths(settings.baseMonth, 1);

  while (cursor <= prevMonth) {
    const cursorManual = Math.round((settings.manualOpeningByMonth[cursor] ?? 0) * 100) / 100;
    const cursorFree = Math.round(summary(data, cursor).free * 100) / 100;
    running = Math.round((running + cursorManual + cursorFree) * 100) / 100;
    cursor = addMonths(cursor, 1);
  }

  const carriedFromPrev = Math.round((running + manualAdjustment) * 100) / 100;

  return {
    month: targetMonth,
    prevMonth,
    prevMonthLabel,
    currentMonthResult,
    carriedFromPrev,
    manualAdjustment,
    freeTotal: Math.round((carriedFromPrev + currentMonthResult) * 100) / 100,
    hasPrevBalance: Math.abs(carriedFromPrev) >= 0.01,
  };
}
