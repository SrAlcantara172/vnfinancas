export interface CardCycleConfig {
  closingDay?: number | null | undefined;
  dueDay?: number | null | undefined;
  cycleConfigured?: boolean | undefined;
  kind?: "credit" | "meal" | undefined;
}

export interface PurchaseCycleInput {
  purchaseDate?: string | undefined; // YYYY-MM-DD
  month: string; // YYYY-MM (legado / fallback)
  installments: number;
  cycleMonth?: string | undefined; // YYYY-MM calculado quando configurado
  refunded?: boolean | undefined;
  refundedInstallments?: Record<string, boolean> | undefined;
  installmentOverrides?: Record<string, number> | undefined;
  paidMonths?: Record<string, boolean> | undefined;
}

export interface CyclePreview {
  closingMonth: string; // YYYY-MM
  closingDay: number;
  closingDateIso: string; // YYYY-MM-DD
  invoiceMonth: string; // YYYY-MM
  invoiceLabel: string; // ex.: "janeiro de 2027"
  dueDay: number;
  dueDateIso: string; // YYYY-MM-DD clampado ao último dia do mês
  usesLegacyFallback: boolean;
}

export function clampDayToMonth(year: number, month1To12: number, day: number): number {
  const safeDay = Math.min(31, Math.max(1, Math.trunc(day)));
  const lastDay = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  return Math.min(safeDay, lastDay);
}

export function validateDay1To31(value: number, label: string): string | null {
  if (!Number.isInteger(value) || value < 1 || value > 31) {
    return `${label} deve ser um dia inteiro entre 1 e 31.`;
  }
  return null;
}

export function validatePositiveAmount(value: number, label = "Valor"): string | null {
  if (!Number.isFinite(value) || value <= 0) {
    return `${label} deve ser maior que zero.`;
  }
  return null;
}

export function validateInstallments(value: number): string | null {
  if (!Number.isInteger(value) || value < 1 || value > 120) {
    return "Número de parcelas deve ser entre 1 e 120.";
  }
  return null;
}

export function addYm(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return ym;
  const total = y * 12 + (m - 1) + deltaMonths;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

export function formatYmPtBr(ym: string): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return ym;
  return new Date(Date.UTC(y, m - 1, 15))
    .toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })
    .toLowerCase();
}

export function hasCycleConfigured(card: CardCycleConfig): boolean {
  if (card.kind === "meal") return false;
  if (card.cycleConfigured === true) return true;
  return typeof card.closingDay === "number" && typeof card.dueDay === "number";
}

/**
 * Regra:
 * - Compra até o dia de fechamento (clampado ao mês da compra) fecha naquele mês.
 * - Compra depois do fechamento fecha no mês seguinte.
 * - Vencimento = primeira ocorrência do dueDay depois do fechamento:
 *   se dueDay <= closingDay, vence no mês seguinte ao fechamento; caso contrário, no mesmo mês.
 */
export function computePurchaseCyclePreview(
  card: CardCycleConfig,
  purchaseDateIso: string,
  fallbackMonth: string,
): CyclePreview {
  const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(purchaseDateIso)
    ? purchaseDateIso
    : `${fallbackMonth}-01`;
  const [yStr, mStr, dStr] = baseDate.split("-");
  const year = Number(yStr) || 2026;
  const monthNum = Number(mStr) || 1;
  const dayNum = Number(dStr) || 1;
  const purchaseYm = `${year}-${String(monthNum).padStart(2, "0")}`;

  if (!hasCycleConfigured(card)) {
    const dueDayLegacy = Math.min(31, Math.max(1, card.dueDay ?? 10));
    const clampedDue = clampDayToMonth(year, monthNum, dueDayLegacy);
    const invYm = fallbackMonth || purchaseYm;
    const clampedClose = clampDayToMonth(year, monthNum, card.closingDay ?? 28);
    return {
      closingMonth: invYm,
      closingDay: clampedClose,
      closingDateIso: `${invYm}-${String(clampedClose).padStart(2, "0")}`,
      invoiceMonth: invYm,
      invoiceLabel: formatYmPtBr(invYm),
      dueDay: clampedDue,
      dueDateIso: `${invYm}-${String(clampedDue).padStart(2, "0")}`,
      usesLegacyFallback: true,
    };
  }

  const closingDayRaw = card.closingDay ?? 28;
  const dueDayRaw = card.dueDay ?? 10;
  const effectiveClosingInPurchaseMonth = clampDayToMonth(year, monthNum, closingDayRaw);

  const closingMonth = dayNum <= effectiveClosingInPurchaseMonth ? purchaseYm : addYm(purchaseYm, 1);
  const [cy, cm] = closingMonth.split("-").map(Number);
  const closingDay = clampDayToMonth(cy || year, cm || monthNum, closingDayRaw);
  const closingDateIso = `${cy || year}-${String(cm || monthNum).padStart(2, "0")}-${String(closingDay).padStart(2, "0")}`;

  const dueOffset = dueDayRaw <= closingDayRaw ? 1 : 0;
  const invoiceMonth = addYm(closingMonth, dueOffset);
  const [iy, im] = invoiceMonth.split("-").map(Number);
  const dueDay = clampDayToMonth(iy || year, im || monthNum, dueDayRaw);
  const dueDateIso = `${iy || year}-${String(im || monthNum).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;

  return {
    closingMonth,
    closingDay,
    closingDateIso,
    invoiceMonth,
    invoiceLabel: formatYmPtBr(invoiceMonth),
    dueDay,
    dueDateIso,
    usesLegacyFallback: false,
  };
}

export function purchaseBaseInvoiceMonth(p: PurchaseCycleInput): string {
  return p.cycleMonth || p.month;
}

export function isInstallmentRefunded(p: PurchaseCycleInput, ym: string): boolean {
  if (p.refunded) return true;
  return Boolean(p.refundedInstallments?.[ym]);
}

export function purchaseInstallmentInInvoiceMonth(
  p: PurchaseCycleInput,
  totalAmountBrl: number,
  targetInvoiceMonth: string,
): number {
  const count = Math.max(1, Math.trunc(p.installments || 1));
  const startYm = purchaseBaseInvoiceMonth(p);
  const [sy, sm] = startYm.split("-").map(Number);
  const [ty, tm] = targetInvoiceMonth.split("-").map(Number);
  if (!sy || !sm || !ty || !tm) return 0;

  const diff = (ty - sy) * 12 + (tm - sm);
  if (diff < 0 || diff >= count) return 0;
  if (isInstallmentRefunded(p, targetInvoiceMonth)) return 0;

  const override = p.installmentOverrides?.[targetInvoiceMonth];
  if (typeof override === "number" && Number.isFinite(override) && override >= 0) {
    return Math.round(override * 100) / 100;
  }

  return Math.round((totalAmountBrl / count) * 100) / 100;
}

export function purchaseRemainingLimitBrl(p: PurchaseCycleInput, totalAmountBrl: number): number {
  if (p.refunded) return 0;
  const count = Math.max(1, Math.trunc(p.installments || 1));
  const startYm = purchaseBaseInvoiceMonth(p);
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const ym = addYm(startYm, i);
    if (isInstallmentRefunded(p, ym)) continue;
    const override = p.installmentOverrides?.[ym];
    const val = typeof override === "number" && Number.isFinite(override) ? override : totalAmountBrl / count;
    sum += val;
  }
  return Math.round(sum * 100) / 100;
}