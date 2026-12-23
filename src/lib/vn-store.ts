import { useSyncExternalStore } from "react";
import type { RealtimeChannel, Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import {
  computePurchaseCyclePreview,
  hasCycleConfigured,
  isInstallmentRefunded,
  purchaseBaseInvoiceMonth,
  purchaseInstallmentInInvoiceMonth,
  purchaseRemainingLimitBrl,
} from "./card-cycle";

export type Income = {
  id: string;
  desc: string;
  amount: number;
  month: string;
  recurring?: boolean | undefined;
};
export type Bill = {
  id: string;
  desc: string;
  amount: number;
  category: string;
  due: string;
  paid: boolean;
  installments?: number | undefined;
  recurring?: boolean | undefined;
  paidMonths?: Record<string, boolean> | undefined;
  discountsByMonth?: Record<string, number> | undefined;
};
export type Transfer = {
  id: string;
  person: string;
  desc?: string | undefined;
  category?: string | undefined;
  amount: number;
  date: string;
  done: boolean;
  installments?: number | undefined;
  recurring?: boolean | undefined;
  paidMonths?: Record<string, boolean> | undefined;
  discountsByMonth?: Record<string, number> | undefined;
};
export type CardKind = "credit" | "meal";
export type Card = {
  id: string;
  name: string;
  limit: number;
  benefitLimit?: number | undefined;
  rechargeDay?: number | undefined;
  dueDay: number;
  closingDay?: number | undefined;
  closingMonth?: string | undefined;
  closingDatesByMonth?: Record<string, string> | undefined;
  cycleConfigured?: boolean | undefined;
  invoiceMonth?: string | undefined;
  last4?: string | undefined;
  kind?: CardKind | undefined;
  paidInvoices?: Record<string, boolean> | undefined;
  paidAmountsByMonth?: Record<string, number> | undefined;
  closedMonths?: Record<string, boolean> | undefined;
  mealAdjustmentsByMonth?: Record<string, number> | undefined;
  invoiceRefundsByMonth?: Record<string, number> | undefined;
};
export type Purchase = {
  id: string;
  cardId: string;
  desc: string;
  amount: number;
  installments: number;
  month: string;
  purchaseDate?: string | undefined;
  cycleMonth?: string | undefined;
  category: string;
  recurring?: boolean | undefined;
  recurringSourceId?: string | undefined;
  recurringConfirmed?: boolean | undefined;
  refunded?: boolean | undefined;
  refundedInstallments?: Record<string, boolean> | undefined;
  installmentOverrides?: Record<string, number> | undefined;
  paidMonths?: Record<string, boolean> | undefined;
  refundsByMonth?: Record<string, number> | undefined;
};
export type Investment = {
  id: string;
  name: string;
  kind: string;
  amount: number;
  month: string;
  note?: string | undefined;
};
export type Wish = {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  category: string;
  completed: boolean;
};
export type Data = {
  incomes: Income[];
  bills: Bill[];
  transfers: Transfer[];
  cards: Card[];
  purchases: Purchase[];
  investments: Investment[];
  wishes: Wish[];
};
export type CardInvoiceLineItem = {
  id: string;
  purchase: Purchase;
  grossAmount: number;
  refundAmount: number;
  amount: number;
  isProjected: boolean;
  missingConfirmedInClosedMonth: boolean;
};
export type CardInvoiceReconciliation = {
  itemsSum: number;
  invoiceTotal: number;
  paidAmount: number;
  difference: number;
  differenceReason: string;
};
type User = { id: string; email: string; name: string };
export type Currency = "BRL" | "EUR";
type State = {
  user: User | null;
  authReady: boolean;
  loadingData: boolean;
  month: string;
  hide: boolean;
  data: Data;
  error: string;
  currency: Currency;
  rate: number;
  rateLive: boolean;
};

const empty: Data = { incomes: [], bills: [], transfers: [], cards: [], purchases: [], investments: [], wishes: [] };
const today = new Date();
export const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const initial: State = {
  user: null,
  authReady: false,
  loadingData: false,
  month: ym(today),
  hide: false,
  data: empty,
  error: "",
  currency: "BRL",
  rate: 6.15,
  rateLive: false,
};

let state: State = initial;
let started = false;
let channel: RealtimeChannel | null = null;
const subs = new Set<() => void>();
const HIDE_KEY = "vnfinancas:hide";
const CARDS_SCHEMA_FALLBACK_KEY = "vnfinancas:cards_schema_fallback:v1";

function set(next: Partial<State>) {
  state = { ...state, ...next };
  subs.forEach((f) => f());
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const COL: Record<string, string> = {
  desc: "description",
  limit: "credit_limit",
  benefitLimit: "benefit_limit",
  rechargeDay: "recharge_day",
  dueDay: "due_day",
  closingDay: "closing_day",
  closingMonth: "closing_month",
  closingDatesByMonth: "closing_dates_by_month",
  cycleConfigured: "cycle_configured",
  invoiceMonth: "invoice_month",
  purchaseDate: "purchase_date",
  cycleMonth: "cycle_month",
  recurringSourceId: "recurring_source_id",
  recurringConfirmed: "recurring_confirmed",
  refundedInstallments: "refunded_installments",
  installmentOverrides: "installment_overrides",
  paidInvoices: "paid_invoices",
  paidAmountsByMonth: "paid_amounts_by_month",
  closedMonths: "closed_months",
  mealAdjustmentsByMonth: "meal_adjustments_by_month",
  invoiceRefundsByMonth: "invoice_refunds_by_month",
  paidMonths: "paid_months",
  discountsByMonth: "discounts_by_month",
  refundsByMonth: "refunds_by_month",
  cardId: "card_id",
  targetAmount: "target_amount",
  savedAmount: "saved_amount",
};
const toDb = (o: object) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [COL[k] ?? k, v]));

function isMissingCardSchemaCol(message: string): boolean {
  return (
    /column of 'cards' in the schema cache/i.test(message) &&
    /(closing_month|closed_months|closing_dates_by_month)/i.test(message)
  );
}

function saveLocalCardCycleFallback(cardId: string, patch: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.parse(localStorage.getItem(CARDS_SCHEMA_FALLBACK_KEY) || "{}") as Record<
      string,
      Record<string, unknown>
    >;
    const prev = raw[cardId] ?? {};
    raw[cardId] = {
      ...prev,
      ...(patch["closing_month"] !== undefined ? { closing_month: patch["closing_month"] } : {}),
      ...(patch["closed_months"] !== undefined ? { closed_months: patch["closed_months"] } : {}),
      ...(patch["closing_dates_by_month"] !== undefined
        ? { closing_dates_by_month: patch["closing_dates_by_month"] }
        : {}),
    };
    localStorage.setItem(CARDS_SCHEMA_FALLBACK_KEY, JSON.stringify(raw));
  } catch { /* ignore */ }
}

function applyLocalCardCycleFallback(cards: Card[]): Card[] {
  if (typeof window === "undefined") return cards;
  try {
    const raw = JSON.parse(localStorage.getItem(CARDS_SCHEMA_FALLBACK_KEY) || "{}") as Record<
      string,
      {
        closing_month?: string;
        closed_months?: Record<string, boolean>;
        closing_dates_by_month?: Record<string, string>;
      }
    >;
    return cards.map((c) => {
      const fb = raw[c.id];
      if (!fb) return c;
      return {
        ...c,
        ...(fb.closing_month !== undefined ? { closingMonth: fb.closing_month } : {}),
        ...(fb.closed_months !== undefined ? { closedMonths: fb.closed_months } : {}),
        ...(fb.closing_dates_by_month !== undefined
          ? { closingDatesByMonth: fb.closing_dates_by_month }
          : {}),
      };
    });
  } catch {
    return cards;
  }
}

function stripMissingCardCols(payload: Record<string, unknown>): Record<string, unknown> {
  const next = { ...payload };
  delete next["closing_month"];
  delete next["closed_months"];
  delete next["closing_dates_by_month"];
  return next;
}

const fromIncome = (r: Row): Income => ({
  id: String(r["id"] ?? ""),
  desc: String(r["description"] ?? ""),
  amount: Number(r["amount"] ?? 0),
  month: String(r["month"] ?? ""),
  recurring: Boolean(r["recurring"]) || /sal[aá]rio/i.test(String(r["description"] ?? "")),
});

const fromBill = (r: Row): Bill => ({
  id: String(r["id"] ?? ""),
  desc: String(r["description"] ?? ""),
  amount: Number(r["amount"] ?? 0),
  category: String(r["category"] ?? "Outros"),
  due: String(r["due"] ?? ""),
  paid: Boolean(r["paid"]),
  installments: r["installments"] ? Number(r["installments"]) : 1,
  recurring: Boolean(r["recurring"]) || r["category"] === "Assinaturas",
  paidMonths:
    r["paid_months"] && typeof r["paid_months"] === "object"
      ? (r["paid_months"] as Record<string, boolean>)
      : {},
  discountsByMonth:
    r["discounts_by_month"] && typeof r["discounts_by_month"] === "object"
      ? (r["discounts_by_month"] as Record<string, number>)
      : {},
});

const fromTransfer = (r: Row): Transfer => {
  const t: Transfer = {
    id: String(r["id"] ?? ""),
    person: String(r["person"] ?? ""),
    amount: Number(r["amount"] ?? 0),
    date: String(r["date"] ?? ""),
    done: Boolean(r["done"]),
    installments: r["installments"] ? Number(r["installments"]) : 1,
    recurring: Boolean(r["recurring"]),
    paidMonths:
      r["paid_months"] && typeof r["paid_months"] === "object"
        ? (r["paid_months"] as Record<string, boolean>)
        : {},
    discountsByMonth:
      r["discounts_by_month"] && typeof r["discounts_by_month"] === "object"
        ? (r["discounts_by_month"] as Record<string, number>)
        : {},
  };
  if (r["description"] != null) t.desc = String(r["description"]);
  if (r["category"] != null) t.category = String(r["category"]);
  return t;
};

const fromCard = (r: Row): Card => {
  const card: Card = {
    id: String(r["id"] ?? ""),
    name: String(r["name"] ?? ""),
    limit: Number(r["credit_limit"] ?? 0),
    dueDay: Number(r["due_day"] ?? 10),
    closingDay: r["closing_day"] != null ? Number(r["closing_day"]) : 28,
    cycleConfigured: Boolean(r["cycle_configured"]),
    kind: r["kind"] === "meal" ? "meal" : "credit",
    paidInvoices:
      r["paid_invoices"] && typeof r["paid_invoices"] === "object"
        ? (r["paid_invoices"] as Record<string, boolean>)
        : {},
    paidAmountsByMonth:
      r["paid_amounts_by_month"] && typeof r["paid_amounts_by_month"] === "object"
        ? (r["paid_amounts_by_month"] as Record<string, number>)
        : {},
    closedMonths:
      r["closed_months"] && typeof r["closed_months"] === "object"
        ? (r["closed_months"] as Record<string, boolean>)
        : {},
    closingDatesByMonth:
      r["closing_dates_by_month"] && typeof r["closing_dates_by_month"] === "object"
        ? (r["closing_dates_by_month"] as Record<string, string>)
        : {},
  };
  if (r["closing_month"] != null) card.closingMonth = String(r["closing_month"]);
  if (r["benefit_limit"] != null) card.benefitLimit = Number(r["benefit_limit"]);
  if (r["recharge_day"] != null) card.rechargeDay = Number(r["recharge_day"]);
  if (r["invoice_month"] != null) card.invoiceMonth = String(r["invoice_month"]);
  if (r["last4"] != null) card.last4 = String(r["last4"]);
  if (r["meal_adjustments_by_month"] && typeof r["meal_adjustments_by_month"] === "object") {
    card.mealAdjustmentsByMonth = r["meal_adjustments_by_month"] as Record<string, number>;
  }
  if (r["invoice_refunds_by_month"] && typeof r["invoice_refunds_by_month"] === "object") {
    card.invoiceRefundsByMonth = r["invoice_refunds_by_month"] as Record<string, number>;
  }
  return card;
};

const fromPurchase = (r: Row): Purchase => {
  const p: Purchase = {
    id: String(r["id"] ?? ""),
    cardId: String(r["card_id"] ?? ""),
    desc: String(r["description"] ?? ""),
    amount: Number(r["amount"] ?? 0),
    installments: Number(r["installments"] ?? 1),
    month: String(r["month"] ?? ""),
    category: String(r["category"] ?? "Outros"),
    recurring: Boolean(r["recurring"]),
    recurringConfirmed: Boolean(r["recurring_confirmed"]),
    refunded: Boolean(r["refunded"]),
    refundedInstallments:
      r["refunded_installments"] && typeof r["refunded_installments"] === "object"
        ? (r["refunded_installments"] as Record<string, boolean>)
        : {},
    installmentOverrides:
      r["installment_overrides"] && typeof r["installment_overrides"] === "object"
        ? (r["installment_overrides"] as Record<string, number>)
        : {},
    paidMonths:
      r["paid_months"] && typeof r["paid_months"] === "object"
        ? (r["paid_months"] as Record<string, boolean>)
        : {},
    refundsByMonth:
      r["refunds_by_month"] && typeof r["refunds_by_month"] === "object"
        ? (r["refunds_by_month"] as Record<string, number>)
        : {},
  };
  if (r["purchase_date"] != null) p.purchaseDate = String(r["purchase_date"]);
  if (r["cycle_month"] != null) p.cycleMonth = String(r["cycle_month"]);
  if (r["recurring_source_id"] != null) p.recurringSourceId = String(r["recurring_source_id"]);
  return p;
};

const fromInvestment = (r: Row): Investment => {
  const inv: Investment = {
    id: String(r["id"] ?? ""),
    name: String(r["name"] ?? ""),
    kind: String(r["kind"] || "Caixinha"),
    amount: Number(r["amount"] ?? 0),
    month: String(r["month"] ?? ""),
  };
  if (r["note"] != null) inv.note = String(r["note"]);
  return inv;
};

const fromWish = (r: Row): Wish => ({
  id: String(r["id"] ?? ""),
  title: String(r["title"] ?? ""),
  targetAmount: Number(r["target_amount"] ?? 0),
  savedAmount: Number(r["saved_amount"] ?? 0),
  category: String(r["category"] || "Outros"),
  completed: Boolean(r["completed"]),
});

async function loadData() {
  const userId = state.user?.id;
  if (!userId) return;
  set({ loadingData: true });
  const sel = (t: string) => supabase.from(t).select("*");
  try {
    const [i, b, t, c, p, inv, w] = await Promise.all([
      sel("incomes"),
      sel("bills"),
      sel("transfers"),
      sel("cards").order("created_at"),
      sel("purchases"),
      sel("investments").order("created_at", { ascending: false }),
      sel("wishes").order("created_at", { ascending: false }),
    ]);
    if (state.user?.id !== userId) return;
    const coreFail = [i, b, t, c, p].find((r) => r.error)?.error;
    if (coreFail) {
      set({ loadingData: false, error: `Não foi possível carregar seus dados: ${coreFail.message}` });
      return;
    }
    set({
      loadingData: false,
      data: {
        incomes: (i.data ?? []).map(fromIncome),
        bills: (b.data ?? []).map(fromBill),
        transfers: (t.data ?? []).map(fromTransfer),
        cards: applyLocalCardCycleFallback((c.data ?? []).map(fromCard)),
        purchases: (p.data ?? []).map(fromPurchase),
        investments: inv.error ? state.data.investments : (inv.data ?? []).map(fromInvestment),
        wishes: w.error ? state.data.wishes : (w.data ?? []).map(fromWish),
      },
    });
  } catch (e) {
    set({ loadingData: false, error: `Falha de conexão: ${(e as Error).message}` });
  }
}

const RATE_KEY = "vnfinancas:eurbrl";
const RATE_TTL = 30 * 60 * 1000;
const FALLBACK_RATE = 6.15;

async function refreshRate() {
  let cached: { rate: number; at: number } | null = null;
  try {
    const c = JSON.parse(localStorage.getItem(RATE_KEY) || "null");
    if (c && Number.isFinite(c.rate) && c.rate > 0 && Number.isFinite(c.at)) cached = c;
  } catch { /* ignore */ }
  if (cached) {
    const fresh = Date.now() - cached.at < RATE_TTL;
    set({ rate: cached.rate, rateLive: fresh });
    if (fresh) return;
  }
  try {
    const r = await fetch("https://economia.awesomeapi.com.br/json/last/EUR-BRL");
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const bid = Number((await r.json())?.EURBRL?.bid);
    if (!Number.isFinite(bid) || bid <= 0) throw new Error("cotação inválida");
    try { localStorage.setItem(RATE_KEY, JSON.stringify({ rate: bid, at: Date.now() })); } catch { /* ignore */ }
    set({ rate: bid, rateLive: true });
  } catch {
    set({ rate: cached?.rate ?? FALLBACK_RATE, rateLive: false });
  }
}

async function loadProfile() {
  const userId = state.user?.id;
  const { data, error } = await supabase.from("profiles").select("currency").single();
  if (state.user?.id !== userId || error) return;
  if (data?.currency === "EUR" || data?.currency === "BRL") set({ currency: data.currency });
}

function subscribeRealtime(userId: string) {
  if (channel) void supabase.removeChannel(channel);
  channel = supabase
    .channel(`purchases:${userId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "purchases", filter: `user_id=eq.${userId}` }, () => { void loadData(); })
    .subscribe();
}

async function applySession(session: Session | null) {
  const u = session?.user;
  if (!u) {
    if (channel) void supabase.removeChannel(channel);
    channel = null;
    set({ user: null, data: empty, authReady: true, loadingData: false, error: "", currency: "BRL" });
    return;
  }
  if (state.user?.id === u.id) return;
  const meta = u.user_metadata as { name?: string } | undefined;
  const email = u.email ?? "";
  set({ user: { id: u.id, email, name: meta?.name?.trim() || email.split("@")[0]! }, data: empty, authReady: false, loadingData: true, error: "" });
  await Promise.all([loadData(), loadProfile()]);
  set({ authReady: true });
  subscribeRealtime(u.id);
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  try { if (localStorage.getItem(HIDE_KEY) === "1") set({ hide: true }); } catch { /* ignore */ }
  void refreshRate();
  setInterval(() => { void refreshRate(); }, RATE_TTL);
  supabase.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => { void applySession(session); }, 0);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void loadData();
  });
}

export function useVn() {
  return useSyncExternalStore(
    (f) => { subs.add(f); start(); return () => subs.delete(f); },
    () => state,
    () => initial,
  );
}

export const uid = () => crypto.randomUUID();

const friendly = (m: string) =>
  /invalid login/i.test(m) ? "E-mail ou senha inválidos."
  : /already registered/i.test(m) ? "E-mail já cadastrado."
  : /not confirmed/i.test(m) ? "Confirme seu e-mail antes de entrar."
  : /signups not allowed/i.test(m) ? "Novos cadastros estão desativados."
  : m;

export const auth = {
  async signUp(name: string, email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
    if (error) throw new Error(friendly(error.message));
    if (!data.session) throw new Error("Conta criada! Confirme o e-mail que enviamos para poder entrar.");
    await applySession(data.session);
  },
  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(friendly(error.message));
    await applySession(data.session);
  },
  async signOut() {
    await supabase.auth.signOut();
    await applySession(null);
  },
};

function persist(run: () => PromiseLike<{ error: { message: string } | null }>) {
  Promise.resolve(run())
    .then(({ error }) => {
      if (error) { set({ error: `Não foi possível salvar: ${friendly(error.message)}` }); void loadData(); }
    })
    .catch((e: Error) => { set({ error: `Falha de conexão: ${e.message}` }); void loadData(); });
}

export const actions = {
  setMonth: (month: string) => set({ month }),
  toggleHide() {
    const hide = !state.hide;
    set({ hide });
    try { localStorage.setItem(HIDE_KEY, hide ? "1" : "0"); } catch { /* ignore */ }
  },
  clearError: () => set({ error: "" }),
  setCurrency(c: Currency) {
    const prev = state.currency;
    const id = state.user?.id;
    if (!id || c === prev) return;
    set({ currency: c });
    const revert = (m: string) => set({ currency: prev, error: `Não foi possível salvar a moeda: ${m}` });
    Promise.resolve(supabase.from("profiles").update({ currency: c }).eq("id", id))
      .then(({ error }) => { if (error) revert(error.message); })
      .catch((e: Error) => revert(e.message));
  },
  add<K extends keyof Data>(k: K, item: Data[K][number]) {
    set({ data: { ...state.data, [k]: [item, ...state.data[k]] } });
    persist(() => supabase.from(k).insert(toDb(item)));
  },
  update<K extends keyof Data>(k: K, id: string, patch: Partial<Data[K][number]>) {
    set({ data: { ...state.data, [k]: (state.data[k] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) } });
    if (k === "cards") {
      const dbPatch = toDb(patch) as Record<string, unknown>;
      saveLocalCardCycleFallback(id, dbPatch);
      persist(async () => {
        const res = await supabase.from("cards").update(dbPatch).eq("id", id);
        if (res.error && isMissingCardSchemaCol(res.error.message)) {
          const retry = await supabase.from("cards").update(stripMissingCardCols(dbPatch)).eq("id", id);
          return { error: retry.error };
        }
        return { error: res.error };
      });
    } else {
      persist(() => supabase.from(k).update(toDb(patch)).eq("id", id));
    }
  },
  remove<K extends keyof Data>(k: K, id: string) {
    const next = { ...state.data, [k]: (state.data[k] as { id: string }[]).filter((x) => x.id !== id) } as Data;
    if (k === "cards") next.purchases = next.purchases.filter((p) => p.cardId !== id);
    set({ data: next });
    persist(() => supabase.from(k).delete().eq("id", id));
  },
  setCardMonthClosingDate(cardId: string, month: string, closingDate: string) {
    const card = state.data.cards.find((c) => c.id === cardId);
    if (!card || card.kind === "meal") return;
    const nextMap: Record<string, string> = { ...(card.closingDatesByMonth ?? {}) };
    if (closingDate.trim()) nextMap[month] = closingDate.trim();
    else delete nextMap[month];
    const parsedDay = Number(closingDate.slice(8, 10));
    const patch: Partial<Card> = {
      closingDatesByMonth: nextMap,
      ...(Number.isFinite(parsedDay) && parsedDay >= 1 && parsedDay <= 31 ? { closingDay: parsedDay } : {}),
    };
    actions.update("cards", cardId, patch);
  },
  saveCardEditable(
    cardId: string,
    patch: Partial<Card> & {
      name?: string;
      kind?: CardKind;
      limit?: number;
      benefitLimit?: number;
      rechargeDay?: number | undefined;
      closingDay?: number | undefined;
      closingMonth?: string | undefined;
      closingDatesByMonth?: Record<string, string> | undefined;
      dueDay?: number | undefined;
      last4?: string | undefined;
      closedMonths?: Record<string, boolean> | undefined;
    },
    options?: { recalculateExisting?: boolean; preserveCurrentBenefitBalance?: number | undefined },
  ) {
    const currentCard = state.data.cards.find((c) => c.id === cardId);
    if (!currentCard) return;

    const nextKind = patch.kind ?? currentCard.kind ?? "credit";
    const nextBenefitLimit = patch.benefitLimit ?? currentCard.benefitLimit ?? currentCard.limit;
    const nextMealAdj = { ...(currentCard.mealAdjustmentsByMonth ?? {}) };
    if (nextKind === "meal" && typeof options?.preserveCurrentBenefitBalance === "number") {
      const targetAvail = options.preserveCurrentBenefitBalance;
      const tempCard: Card = {
        ...currentCard,
        kind: "meal",
        benefitLimit: nextBenefitLimit,
        limit: nextBenefitLimit,
      };
      const base = mealAvailableInMonth(state.data, tempCard, state.month, false);
      const diff = Math.round((targetAvail - base.available) * 100) / 100;
      if (Math.abs(diff) >= 0.005) nextMealAdj[state.month] = diff;
      else delete nextMealAdj[state.month];
    }

    const cardPatch: Partial<Card> = {
      ...patch,
      name: patch.name ?? currentCard.name,
      kind: nextKind,
      limit: nextKind === "meal" ? nextBenefitLimit : (patch.limit ?? currentCard.limit),
      benefitLimit: nextBenefitLimit,
      mealAdjustmentsByMonth: nextMealAdj,
      ...(patch.rechargeDay !== undefined ? { rechargeDay: patch.rechargeDay } : {}),
      ...(nextKind === "credit"
        ? {
            closingDay: patch.closingDay ?? currentCard.closingDay ?? 28,
            closingDatesByMonth: patch.closingDatesByMonth ?? currentCard.closingDatesByMonth ?? {},
            dueDay: patch.dueDay ?? currentCard.dueDay ?? 10,
            cycleConfigured: true,
          }
        : {}),
      ...(patch.last4 !== undefined ? { last4: patch.last4 } : {}),
    };

    const updatedCards = state.data.cards.map((c) => (c.id === cardId ? { ...c, ...cardPatch } : c));
    const updatedCard = updatedCards.find((c) => c.id === cardId);

    const updatedPurchases =
      nextKind === "credit" && updatedCard && options?.recalculateExisting
        ? state.data.purchases.map((p) => {
            if (p.cardId !== cardId) return p;
            const baseDate = p.purchaseDate ?? `${p.month}-01`;
            const preview = computePurchaseCyclePreview(updatedCard, baseDate, p.month);
            return { ...p, cycleMonth: preview.invoiceMonth };
          })
        : state.data.purchases;

    set({ data: { ...state.data, cards: updatedCards, purchases: updatedPurchases } });

    const run = async () => {
      const cardDbPatch = toDb(cardPatch) as Record<string, unknown>;
      saveLocalCardCycleFallback(cardId, cardDbPatch);
      let cardRes = await supabase.from("cards").update(cardDbPatch).eq("id", cardId);
      if (cardRes.error && isMissingCardSchemaCol(cardRes.error.message)) {
        cardRes = await supabase.from("cards").update(stripMissingCardCols(cardDbPatch)).eq("id", cardId);
      }
      if (cardRes.error) return { error: cardRes.error };
      if (nextKind === "credit" && options?.recalculateExisting) {
        const targets = updatedPurchases.filter((p) => p.cardId === cardId);
        for (const p of targets) {
          const pRes = await supabase.from("purchases").update(toDb({ cycleMonth: p.cycleMonth })).eq("id", p.id);
          if (pRes.error) return { error: pRes.error };
        }
      }
      return { error: null };
    };
    persist(run);
  },
  updatePurchaseEditable(
    purchaseId: string,
    next: {
      cardId: string;
      desc: string;
      amount: number;
      installments: number;
      purchaseDate: string;
      category: string;
      installmentAmountOverride?: number | undefined;
      preservePaid?: boolean | undefined;
    },
  ) {
    const card = state.data.cards.find((c) => c.id === next.cardId);
    const isMeal = card?.kind === "meal";
    const preview = !isMeal && card ? computePurchaseCyclePreview(card, next.purchaseDate, next.purchaseDate.slice(0, 7)) : null;
    const cycleMonth = isMeal ? next.purchaseDate.slice(0, 7) : (preview?.invoiceMonth ?? next.purchaseDate.slice(0, 7));

    let updatedRecord: Purchase | null = null;
    const updatedPurchases = state.data.purchases.map((p) => {
      if (p.id !== purchaseId) return p;
      const paidMonths = next.preservePaid ? { ...(p.paidMonths ?? {}) } : {};
      const overrides: Record<string, number> = { ...(p.installmentOverrides ?? {}) };
      if (typeof next.installmentAmountOverride === "number" && next.installmentAmountOverride > 0) {
        overrides[cycleMonth] = Math.round(next.installmentAmountOverride * 100) / 100;
      }
      updatedRecord = {
        ...p,
        cardId: next.cardId,
        desc: next.desc,
        amount: next.amount,
        installments: isMeal ? 1 : next.installments,
        purchaseDate: next.purchaseDate,
        month: cycleMonth,
        cycleMonth,
        category: next.category,
        paidMonths,
        installmentOverrides: overrides,
      };
      return updatedRecord;
    });

    set({ data: { ...state.data, purchases: updatedPurchases } });
    if (!updatedRecord) return;
    const rec = updatedRecord as Purchase;
    persist(() =>
      supabase
        .from("purchases")
        .update(
          toDb({
            cardId: rec.cardId,
            desc: rec.desc,
            amount: rec.amount,
            installments: rec.installments,
            purchaseDate: rec.purchaseDate,
            month: rec.month,
            cycleMonth: rec.cycleMonth,
            category: rec.category,
            paidMonths: rec.paidMonths ?? {},
            installmentOverrides: rec.installmentOverrides ?? {},
          }),
        )
        .eq("id", purchaseId),
    );
  },
  togglePurchaseRefund(purchaseId: string, invoiceMonth?: string) {
    const p = state.data.purchases.find((x) => x.id === purchaseId);
    if (!p) return;
    if (!invoiceMonth) {
      actions.update("purchases", purchaseId, { refunded: !p.refunded });
      return;
    }
    const map: Record<string, boolean> = { ...(p.refundedInstallments ?? {}) };
    if (map[invoiceMonth]) delete map[invoiceMonth];
    else map[invoiceMonth] = true;
    actions.update("purchases", purchaseId, { refundedInstallments: map });
  },
  toggleBillPaid(billId: string, month: string) {
    const bill = state.data.bills.find((b) => b.id === billId);
    if (!bill) return;
    const nextPaid = !isBillPaid(bill, month);
    const nextMap: Record<string, boolean> = { ...(bill.paidMonths ?? {}) };
    if (nextPaid) nextMap[month] = true;
    else delete nextMap[month];
    actions.update("bills", billId, { paidMonths: nextMap, paid: nextPaid });
  },
  setBillDiscount(billId: string, month: string, discountAmount: number) {
    const bill = state.data.bills.find((b) => b.id === billId);
    if (!bill) return;
    const clamped = Math.max(0, Math.min(bill.amount, Math.round(discountAmount * 100) / 100));
    const nextMap: Record<string, number> = { ...(bill.discountsByMonth ?? {}) };
    if (clamped > 0) nextMap[month] = clamped;
    else delete nextMap[month];
    actions.update("bills", billId, { discountsByMonth: nextMap });
  },
  toggleTransferDone(transferId: string, month: string) {
    const transfer = state.data.transfers.find((t) => t.id === transferId);
    if (!transfer) return;
    const nextDone = !isTransferDone(transfer, month);
    const nextMap: Record<string, boolean> = { ...(transfer.paidMonths ?? {}) };
    if (nextDone) nextMap[month] = true;
    else delete nextMap[month];
    actions.update("transfers", transferId, { paidMonths: nextMap, done: nextDone });
  },
  setTransferDiscount(transferId: string, month: string, discountAmount: number) {
    const transfer = state.data.transfers.find((t) => t.id === transferId);
    if (!transfer) return;
    const clamped = Math.max(0, Math.min(transfer.amount, Math.round(discountAmount * 100) / 100));
    const nextMap: Record<string, number> = { ...(transfer.discountsByMonth ?? {}) };
    if (clamped > 0) nextMap[month] = clamped;
    else delete nextMap[month];
    actions.update("transfers", transferId, { discountsByMonth: nextMap });
  },
  setInvoiceRefund(cardId: string, month: string, refundAmount: number) {
    const card = state.data.cards.find((c) => c.id === cardId);
    if (!card || card.kind === "meal") return;
    const clamped = Math.max(0, Math.round(refundAmount * 100) / 100);
    const nextMap: Record<string, number> = { ...(card.invoiceRefundsByMonth ?? {}) };
    if (clamped > 0) nextMap[month] = clamped;
    else delete nextMap[month];
    actions.update("cards", cardId, { invoiceRefundsByMonth: nextMap });
  },
  setPurchaseRefund(purchaseId: string, month: string, refundAmount: number) {
    const purchase = state.data.purchases.find((p) => p.id === purchaseId);
    if (!purchase) return;
    const gross = purchaseGrossInMonth(purchase, month);
    const clamped = Math.max(0, Math.min(gross > 0 ? gross : purchase.amount, Math.round(refundAmount * 100) / 100));
    const nextMap: Record<string, number> = { ...(purchase.refundsByMonth ?? {}) };
    if (clamped > 0) nextMap[month] = clamped;
    else delete nextMap[month];
    actions.update("purchases", purchaseId, { refundsByMonth: nextMap });
  },
  setMealMonthBalance(cardId: string, month: string, actualAvailableBrl: number) {
    const card = state.data.cards.find((c) => c.id === cardId);
    if (!card || card.kind !== "meal") return;
    const base = mealAvailableInMonth(state.data, card, month, false);
    const diff = Math.round((actualAvailableBrl - base.available) * 100) / 100;
    const nextMap: Record<string, number> = { ...(card.mealAdjustmentsByMonth ?? {}) };
    if (Math.abs(diff) >= 0.005) nextMap[month] = diff;
    else delete nextMap[month];
    actions.update("cards", cardId, { mealAdjustmentsByMonth: nextMap });
  },
  togglePurchasePaid(purchaseId: string, month: string) {
    const purchase = state.data.purchases.find((p) => p.id === purchaseId);
    if (!purchase) return;
    const nextPaid = !isPurchasePaid(purchase, month);
    const nextMap: Record<string, boolean> = { ...(purchase.paidMonths ?? {}) };
    if (nextPaid) nextMap[month] = true;
    else delete nextMap[month];
    actions.update("purchases", purchaseId, { paidMonths: nextMap });
  },
  toggleInvoiceClosed(cardId: string, month: string) {
    const card = state.data.cards.find((c) => c.id === cardId);
    if (!card || card.kind === "meal") return;
    const nextClosed: Record<string, boolean> = { ...(card.closedMonths ?? {}) };
    if (nextClosed[month]) delete nextClosed[month];
    else nextClosed[month] = true;
    actions.update("cards", cardId, { closedMonths: nextClosed });
  },
  toggleInvoicePaid(cardId: string, month: string) {
    const card = state.data.cards.find((c) => c.id === cardId);
    if (!card || card.kind === "meal") return;
    const key = `${cardId}:${month}`;
    const nextMap: Record<string, boolean> = { ...(card.paidInvoices ?? {}) };
    const nextPaidAmounts: Record<string, number> = { ...(card.paidAmountsByMonth ?? {}) };
    const markAllPaid = !nextMap[key];

    if (markAllPaid) {
      nextMap[key] = true;
      const currentPaidTotal = invoice(state.data, cardId, month);
      nextPaidAmounts[month] = Math.round(currentPaidTotal * 100) / 100;
    } else {
      delete nextMap[key];
      delete nextPaidAmounts[month];
    }

    const updatedPurchases = state.data.purchases.map((p) => {
      if (p.cardId !== cardId || purchaseGrossInMonth(p, month) <= 0) return p;
      const pMap: Record<string, boolean> = { ...(p.paidMonths ?? {}) };
      if (markAllPaid) pMap[month] = true;
      else delete pMap[month];
      return { ...p, paidMonths: pMap };
    });

    set({
      data: {
        ...state.data,
        cards: state.data.cards.map((c) =>
          c.id === cardId
            ? { ...c, paidInvoices: nextMap, paidAmountsByMonth: nextPaidAmounts }
            : c,
        ),
        purchases: updatedPurchases,
      },
    });

    const run = async () => {
      const cardRes = await supabase
        .from("cards")
        .update(toDb({ paidInvoices: nextMap, paidAmountsByMonth: nextPaidAmounts }))
        .eq("id", cardId);
      if (cardRes.error) return { error: cardRes.error };
      const targets = updatedPurchases.filter((p) => p.cardId === cardId && purchaseGrossInMonth(p, month) > 0);
      for (const p of targets) {
        const pRes = await supabase.from("purchases").update(toDb({ paidMonths: p.paidMonths ?? {} })).eq("id", p.id);
        if (pRes.error) return { error: pRes.error };
      }
      return { error: null };
    };

    persist(run);
  },
  addWishDeposit(wishId: string, deltaBrl: number) {
    const wish = state.data.wishes.find((w) => w.id === wishId);
    if (!wish) return;
    const nextSaved = Math.max(0, Math.round((wish.savedAmount + deltaBrl) * 100) / 100);
    const completed = wish.targetAmount > 0 && nextSaved >= wish.targetAmount;
    actions.update("wishes", wishId, { savedAmount: nextSaved, completed });
  },
};

export function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return ym(new Date(y!, m! - 1 + n, 1));
}
export function monthDiff(a: string, b: string) {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb! - ya!) * 12 + (mb! - ma!);
}
export function isRecurringIncome(i: Income): boolean {
  return Boolean(i.recurring) || /sal[aá]rio/i.test(i.desc);
}
export function incomeInMonth(i: Income, month: string): boolean {
  if (isRecurringIncome(i)) return monthDiff(i.month, month) >= 0;
  return i.month === month;
}
export function isRecurringBill(b: Bill): boolean {
  return Boolean(b.recurring) || b.category === "Assinaturas";
}
export function isBillPaid(b: Bill, month: string): boolean {
  if (b.paidMonths && Object.prototype.hasOwnProperty.call(b.paidMonths, month)) {
    return Boolean(b.paidMonths[month]);
  }
  if (b.paidMonths && Object.keys(b.paidMonths).length > 0) {
    return false;
  }
  return Boolean(b.paid) && b.due.startsWith(month);
}
export function billDiscountInMonth(b: Bill, month: string): number {
  const raw = Number(b.discountsByMonth?.[month] ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(b.amount, Math.round(raw * 100) / 100);
}
export function billEffectiveAmount(b: Bill, month: string): number {
  return Math.max(0, Math.round((b.amount - billDiscountInMonth(b, month)) * 100) / 100);
}
export function billTotalDiscounts(b: Bill): number {
  const vals = Object.values(b.discountsByMonth ?? {});
  const sum = vals.reduce((acc, v) => acc + (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0), 0);
  return Math.round(sum * 100) / 100;
}
export function billRemainingAmount(b: Bill, month: string): number {
  if (isRecurringBill(b)) return billEffectiveAmount(b, month);
  const count = b.installments && b.installments > 1 ? b.installments : 1;
  if (count <= 1) return isBillPaid(b, month) ? 0 : billEffectiveAmount(b, month);
  const originalTotal = Math.round(b.amount * count * 100) / 100;
  const currentNum = billInstallmentNum(b, month);
  const paidInstallmentsCount = currentNum > 0
    ? (isBillPaid(b, month) ? currentNum : Math.max(0, currentNum - 1))
    : 0;
  const paidPrincipal = Math.round(paidInstallmentsCount * b.amount * 100) / 100;
  const discountSaved = billTotalDiscounts(b);
  return Math.max(0, Math.round((originalTotal - paidPrincipal - discountSaved) * 100) / 100);
}
export function isRecurringTransfer(t: Transfer): boolean {
  return Boolean(t.recurring);
}
export function isTransferDone(t: Transfer, month: string): boolean {
  if (t.paidMonths && Object.prototype.hasOwnProperty.call(t.paidMonths, month)) {
    return Boolean(t.paidMonths[month]);
  }
  if (t.paidMonths && Object.keys(t.paidMonths).length > 0) {
    return false;
  }
  return Boolean(t.done) && t.date.startsWith(month);
}
export function transferDiscountInMonth(t: Transfer, month: string): number {
  const raw = Number(t.discountsByMonth?.[month] ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(t.amount, Math.round(raw * 100) / 100);
}
export function transferEffectiveAmount(t: Transfer, month: string): number {
  return Math.max(0, Math.round((t.amount - transferDiscountInMonth(t, month)) * 100) / 100);
}
export function transferTotalDiscounts(t: Transfer): number {
  const vals = Object.values(t.discountsByMonth ?? {});
  const sum = vals.reduce((acc, v) => acc + (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0), 0);
  return Math.round(sum * 100) / 100;
}
export function transferInstallmentNum(t: Transfer, month: string): number {
  const startMonth = t.date.slice(0, 7);
  if (!startMonth || startMonth.length < 7) return month === t.date.slice(0, 7) ? 1 : 0;
  const diff = monthDiff(startMonth, month);
  if (diff < 0) return 0;
  if (isRecurringTransfer(t)) return diff + 1;
  const count = t.installments && t.installments > 1 ? t.installments : 1;
  if (diff >= count) return 0;
  return diff + 1;
}
export function transferEndMonth(t: Transfer): string | null {
  if (isRecurringTransfer(t)) return null;
  const count = t.installments && t.installments > 1 ? t.installments : 1;
  const startMonth = t.date.slice(0, 7);
  if (!startMonth || startMonth.length < 7) return null;
  return addMonths(startMonth, count - 1);
}
export function transferRemainingAmount(t: Transfer, month: string): number {
  if (isRecurringTransfer(t)) return transferEffectiveAmount(t, month);
  const count = t.installments && t.installments > 1 ? t.installments : 1;
  if (count <= 1) return isTransferDone(t, month) ? 0 : transferEffectiveAmount(t, month);
  const originalTotal = Math.round(t.amount * count * 100) / 100;
  const currentNum = transferInstallmentNum(t, month);
  const paidInstallmentsCount = currentNum > 0
    ? (isTransferDone(t, month) ? currentNum : Math.max(0, currentNum - 1))
    : 0;
  const paidPrincipal = Math.round(paidInstallmentsCount * t.amount * 100) / 100;
  const discountSaved = transferTotalDiscounts(t);
  return Math.max(0, Math.round((originalTotal - paidPrincipal - discountSaved) * 100) / 100);
}
export function isPurchasePaid(p: Purchase, month: string): boolean {
  return Boolean(p.paidMonths?.[month]);
}
export function purchaseGrossInMonth(p: Purchase, month: string): number {
  if (p.refunded || isInstallmentRefunded(p, month)) return 0;
  if (p.recurring) {
    const start = purchaseBaseInvoiceMonth(p);
    return monthDiff(start, month) >= 0 ? p.amount : 0;
  }
  return purchaseInstallmentInInvoiceMonth(p, p.amount, month);
}
export function purchaseRefundInMonth(p: Purchase, month: string): number {
  const gross = purchaseGrossInMonth(p, month);
  if (gross <= 0) return 0;
  const raw = Number(p.refundsByMonth?.[month] ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(gross, Math.round(raw * 100) / 100);
}
export function cardInvoiceRefundInMonth(card: Card | undefined, month: string): number {
  if (!card || card.kind === "meal") return 0;
  const raw = Number(card.invoiceRefundsByMonth?.[month] ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.round(raw * 100) / 100;
}
export function isInvoiceClosed(card: Card, month: string): boolean {
  if (card.kind === "meal") return false;
  return Boolean(card.closedMonths?.[month]);
}
export function cardClosingDateInMonth(card: Card, month: string): string | undefined {
  const byMonth = card.closingDatesByMonth?.[month];
  if (byMonth) return byMonth;
  if (card.closingMonth === month && card.closingDay) {
    const day = String(Math.min(31, Math.max(1, card.closingDay))).padStart(2, "0");
    return `${month}-${day}`;
  }
  return undefined;
}
export function cardPaidAmountInMonth(d: Data, card: Card, month: string): number {
  if (card.kind === "meal") return 0;
  const recorded = card.paidAmountsByMonth?.[month];
  if (typeof recorded === "number" && Number.isFinite(recorded) && recorded > 0) {
    return Math.round(recorded * 100) / 100;
  }
  const inv = invoice(d, card.id, month);
  const pending = invoicePending(d, card.id, month);
  if (card.paidInvoices?.[`${card.id}:${month}`] && pending <= 0.005) {
    return inv;
  }
  return Math.max(0, Math.round((inv - pending) * 100) / 100);
}
export function billInstallmentNum(b: Bill, month: string): number {
  const startMonth = b.due.slice(0, 7);
  const diff = monthDiff(startMonth, month);
  if (diff < 0) return 0;
  if (isRecurringBill(b)) return diff + 1;
  const count = b.installments && b.installments > 1 ? b.installments : 1;
  if (diff >= count) return 0;
  return diff + 1;
}
export function billEndMonth(b: Bill): string | null {
  if (isRecurringBill(b)) return null;
  const count = b.installments && b.installments > 1 ? b.installments : 1;
  const startMonth = b.due.slice(0, 7);
  return addMonths(startMonth, count - 1);
}
export function shortMonthLabel(ymStr: string): string {
  const [y, mo] = ymStr.split("-").map(Number);
  const label = new Date(y!, mo! - 1, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  return `${label.slice(0, 3)}./${y}`;
}
export function isMealCard(d: Data, cardId: string) {
  return d.cards.find((c) => c.id === cardId)?.kind === "meal";
}

function normalizePurchaseDesc(desc: string): string {
  return desc.trim().toLowerCase().replace(/\s+/g, " ");
}

function amountsAreEquivalent(a: number, b: number): boolean {
  return Math.abs(a - b) <= 0.05;
}

export function cardInvoiceLineItems(d: Data, cardId: string, month: string): CardInvoiceLineItem[] {
  const card = d.cards.find((c) => c.id === cardId);
  if (!card || card.kind === "meal") return [];

  const cardPurchases = d.purchases.filter((p) => p.cardId === cardId);
  const realItems: CardInvoiceLineItem[] = [];
  const realSourceIds = new Set<string>();
  const realDescAmounts: Array<{ key: string; amount: number; confirmed: boolean }> = [];

  for (const p of cardPurchases) {
    if (p.recurring) continue;
    const gross = purchaseGrossInMonth(p, month);
    if (gross <= 0) continue;
    const refund = purchaseRefundInMonth(p, month);
    const amount = Math.max(0, Math.round((gross - refund) * 100) / 100);
    realItems.push({
      id: p.id,
      purchase: p,
      grossAmount: gross,
      refundAmount: refund,
      amount,
      isProjected: false,
      missingConfirmedInClosedMonth: false,
    });
    if (p.recurringSourceId) realSourceIds.add(p.recurringSourceId);
    realDescAmounts.push({
      key: normalizePurchaseDesc(p.desc),
      amount: gross,
      confirmed: Boolean(p.recurringConfirmed),
    });
  }

  const closed = isInvoiceClosed(card, month);
  const projectedItems: CardInvoiceLineItem[] = [];

  for (const p of cardPurchases) {
    if (!p.recurring) continue;
    const baseMonth = purchaseBaseInvoiceMonth(p);
    if (baseMonth && monthDiff(baseMonth, month) < 0) continue;
    if (p.refunded || isInstallmentRefunded(p, month)) continue;

    const gross = Math.max(0, Number(p.amount) || 0);
    const key = normalizePurchaseDesc(p.desc);
    const matchedBySource = realSourceIds.has(p.id);
    const matchedByEquivalentReal = realDescAmounts.some(
      (r) => r.key === key && (r.confirmed || amountsAreEquivalent(r.amount, gross)),
    );

    if (matchedBySource || matchedByEquivalentReal) {
      continue;
    }

    const refund = purchaseRefundInMonth(p, month);
    const amount = Math.max(0, Math.round((gross - refund) * 100) / 100);
    projectedItems.push({
      id: `proj:${p.id}:${month}`,
      purchase: p,
      grossAmount: gross,
      refundAmount: refund,
      amount,
      isProjected: true,
      missingConfirmedInClosedMonth: closed,
    });
  }

  return [...realItems, ...projectedItems];
}

export function cardInvoiceReconciliation(d: Data, cardId: string, month: string): CardInvoiceReconciliation {
  const card = d.cards.find((c) => c.id === cardId);
  if (!card || card.kind === "meal") {
    return { itemsSum: 0, invoiceTotal: 0, paidAmount: 0, difference: 0, differenceReason: "Sem fatura" };
  }
  const items = cardInvoiceLineItems(d, cardId, month);
  const itemsSum = Math.round(items.reduce((acc, item) => acc + item.amount, 0) * 100) / 100;
  const invRefund = cardInvoiceRefundInMonth(card, month);
  const invoiceTotal = Math.max(0, Math.round((itemsSum - invRefund) * 100) / 100);
  const paidAmount = cardPaidAmountInMonth(d, card, month);
  const difference = Math.round((itemsSum - invoiceTotal) * 100) / 100;

  let differenceReason = "Sem divergência";
  if (invRefund > 0) {
    differenceReason = `Estorno na fatura (-${invRefund.toFixed(2)})`;
  } else if (items.some((x) => x.missingConfirmedInClosedMonth)) {
    differenceReason = "Inclui prevista sem cobrança localizada em mês fechado";
  }

  return { itemsSum, invoiceTotal, paidAmount, difference, differenceReason };
}

export function isInvoicePaid(card: Card, month: string, d?: Data): boolean {
  if (card.kind === "meal") return false;
  if (card.paidInvoices?.[`${card.id}:${month}`]) return true;
  if (!d) return false;
  const items = cardInvoiceLineItems(d, card.id, month).filter((item) => !item.isProjected && item.grossAmount > 0);
  return items.length > 0 && items.every((item) => isPurchasePaid(item.purchase, month));
}
export function invoicePending(d: Data, cardId: string, month: string): number {
  const card = d.cards.find((c) => c.id === cardId);
  if (!card || card.kind === "meal") return 0;
  if (card.paidInvoices?.[`${card.id}:${month}`]) return 0;
  const refund = cardInvoiceRefundInMonth(card, month);
  const rawPending = cardInvoiceLineItems(d, cardId, month)
    .filter((item) => item.isProjected || !isPurchasePaid(item.purchase, month))
    .reduce((sum, item) => sum + item.amount, 0);
  return Math.max(0, Math.round((rawPending - refund) * 100) / 100);
}
export function installmentIn(p: Purchase, month: string) {
  const gross = purchaseGrossInMonth(p, month);
  if (gross <= 0) return 0;
  return Math.max(0, Math.round((gross - purchaseRefundInMonth(p, month)) * 100) / 100);
}
export function invoice(d: Data, cardId: string | null, month: string) {
  const targetCards = d.cards.filter((c) => c.kind !== "meal" && (!cardId || c.id === cardId));
  const purchasesSum = targetCards.reduce(
    (sum, c) => sum + cardInvoiceLineItems(d, c.id, month).reduce((acc, item) => acc + item.amount, 0),
    0,
  );
  const refundsSum = targetCards.reduce((s, c) => s + cardInvoiceRefundInMonth(c, month), 0);
  return Math.max(0, Math.round((purchasesSum - refundsSum) * 100) / 100);
}
export function mealSpentInMonth(d: Data, cardId: string, month: string) {
  return d.purchases
    .filter((p) => p.cardId === cardId && purchaseBaseInvoiceMonth(p) === month && !p.refunded && !isInstallmentRefunded(p, month))
    .reduce((s, p) => s + Math.max(0, Math.round((p.amount - purchaseRefundInMonth(p, month)) * 100) / 100), 0);
}
export function mealRechargeInMonth(card: Card): number {
  if (typeof card.benefitLimit === "number" && card.benefitLimit > 0) return card.benefitLimit;
  return Math.max(0, Number(card.limit || 0));
}
export function mealAvailableInMonth(
  d: Data,
  card: Card,
  month: string,
  includeAdjustment = true,
): { available: number; carryover: number; spent: number; budget: number; recharge: number } {
  const recharge = mealRechargeInMonth(card);
  const monthsToWalk = Array.from(new Set(
    d.purchases
      .filter((p) => p.cardId === card.id && purchaseBaseInvoiceMonth(p) < month)
      .map((p) => purchaseBaseInvoiceMonth(p))
  )).sort();

  let carryover = 0;
  if (monthsToWalk.length > 0) {
    let cursor = monthsToWalk[0]!;
    while (cursor < month) {
      const spentPrev = mealSpentInMonth(d, card.id, cursor);
      const adjPrev = Number(card.mealAdjustmentsByMonth?.[cursor] ?? 0);
      const availPrev = recharge + carryover - spentPrev + (Number.isFinite(adjPrev) ? adjPrev : 0);
      carryover = Math.max(0, Math.round(availPrev * 100) / 100);
      cursor = addMonths(cursor, 1);
    }
  }

  const spent = mealSpentInMonth(d, card.id, month);
  const budget = Math.round((recharge + carryover) * 100) / 100;
  const rawAvailable = Math.round((budget - spent) * 100) / 100;
  const monthAdj = includeAdjustment ? Number(card.mealAdjustmentsByMonth?.[month] ?? 0) : 0;
  const available = Math.round((rawAvailable + (Number.isFinite(monthAdj) ? monthAdj : 0)) * 100) / 100;
  return { available, carryover, spent, budget, recharge };
}
export function usedLimit(d: Data, cardId: string, month: string) {
  const card = d.cards.find((c) => c.id === cardId);
  if (!card || card.kind === "meal") return 0;

  const currentItems = cardInvoiceLineItems(d, cardId, month);
  const projectedIds = new Set(
    currentItems.filter((item) => item.isProjected).map((item) => item.purchase.id),
  );
  const currentMonthOpen = currentItems
    .filter((item) => item.isProjected || !isPurchasePaid(item.purchase, month))
    .reduce((sum, item) => sum + item.amount, 0);

  const futureInstallments = d.purchases
    .filter((p) => p.cardId === cardId && !p.refunded && !p.recurring)
    .reduce((sum, p) => {
      const start = purchaseBaseInvoiceMonth(p);
      let t = 0;
      for (let i = 0; i < p.installments; i++) {
        const instMonth = addMonths(start, i);
        if (monthDiff(month, instMonth) <= 0) continue;
        if (isPurchasePaid(p, instMonth) || isInstallmentRefunded(p, instMonth)) continue;
        t += purchaseInstallmentInInvoiceMonth(p, p.amount, instMonth);
      }
      return sum + Math.min(t, purchaseRemainingLimitBrl(p, p.amount));
    }, 0);

  const futureRecurring = d.purchases
    .filter((p) => p.cardId === cardId && !p.refunded && p.recurring && !projectedIds.has(p.id))
    .reduce((sum, p) => {
      const start = purchaseBaseInvoiceMonth(p);
      if (monthDiff(start, month) < 0) return sum;
      return sum + Math.max(0, Number(p.amount) || 0);
    }, 0);

  const invoiceRefund = cardInvoiceRefundInMonth(card, month);
  return Math.max(0, Math.round((currentMonthOpen + futureInstallments + futureRecurring - invoiceRefund) * 100) / 100);
}
export function summary(d: Data, month: string) {
  const income = d.incomes.filter((i) => incomeInMonth(i, month)).reduce((s, i) => s + i.amount, 0);
  const bills = d.bills.filter((b) => billInstallmentNum(b, month) > 0);
  const billsTotal = bills.reduce((s, b) => s + billEffectiveAmount(b, month), 0);
  const billsPending = bills.filter((b) => !isBillPaid(b, month)).reduce((s, b) => s + billEffectiveAmount(b, month), 0);
  const billsPaid = Math.max(0, Math.round((billsTotal - billsPending) * 100) / 100);
  const cards = invoice(d, null, month);
  const cardsPending = d.cards
    .filter((c) => c.kind !== "meal")
    .reduce((s, c) => s + invoicePending(d, c.id, month), 0);
  const cardsPaid = Math.max(0, Math.round((cards - cardsPending) * 100) / 100);
  const pendingTotal = billsPending + cardsPending;
  const transfers = d.transfers.filter((t) => transferInstallmentNum(t, month) > 0);
  const transfersTotal = transfers.reduce((s, t) => s + transferEffectiveAmount(t, month), 0);
  const transfersPending = transfers.filter((t) => !isTransferDone(t, month)).reduce((s, t) => s + transferEffectiveAmount(t, month), 0);
  const transfersDone = Math.max(0, Math.round((transfersTotal - transfersPending) * 100) / 100);
  const expenses = billsTotal + cards;
  const paidOutTotal = Math.round((billsPaid + cardsPaid + transfersDone) * 100) / 100;
  const expectedInAccount = Math.round((income - paidOutTotal) * 100) / 100;
  const piggyTotal = d.investments.reduce((s, inv) => s + inv.amount, 0);
  return {
    income,
    billsTotal,
    billsPending,
    billsPaid,
    cards,
    cardsPending,
    cardsPaid,
    pendingTotal,
    expenses,
    transfersTotal,
    transfersPending,
    transfersDone,
    transfersCount: transfers.length,
    paidOutTotal,
    expectedInAccount,
    piggyTotal,
    free: income - expenses - transfersTotal,
  };
}
export const brl = (v: number, hide = false) => {
  const eur = state.currency === "EUR";
  if (hide) return eur ? "€ •••••" : "R$ •••••";
  return (eur ? v / state.rate : v).toLocaleString("pt-BR", { style: "currency", currency: eur ? "EUR" : "BRL" });
};
export const toBrl = (v: number) => Math.round((state.currency === "EUR" ? v * state.rate : v) * 100) / 100;
export const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  const formatted = new Date(y!, mo! - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return formatted.replace(/\s+De\s+/i, " de ").toLowerCase();
};
export const CATEGORIES = ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Assinaturas", "Empréstimo", "Outros"];
export const INVESTMENT_KINDS = ["Caixinha", "Fundo", "Tesouro / CDB", "Reserva", "Outro"];
export { hasCycleConfigured };

