import { useSyncExternalStore } from "react";
import type { RealtimeChannel, Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type Income = {
  id: string;
  desc: string;
  amount: number;
  month: string;
  recurring?: boolean;
};
export type Bill = {
  id: string;
  desc: string;
  amount: number;
  category: string;
  due: string;
  paid: boolean;
  installments?: number;
  recurring?: boolean;
  paidMonths?: Record<string, boolean>;
};
export type Transfer = { id: string; person: string; amount: number; date: string; done: boolean };
export type CardKind = "credit" | "meal";
export type Card = {
  id: string;
  name: string;
  limit: number;
  dueDay: number;
  closingDay?: number;
  invoiceMonth?: string;
  last4?: string;
  kind?: CardKind;
  paidInvoices?: Record<string, boolean>;
};
export type Purchase = {
  id: string;
  cardId: string;
  desc: string;
  amount: number;
  installments: number;
  month: string;
  category: string;
  recurring?: boolean;
  paidMonths?: Record<string, boolean>;
};
export type Investment = {
  id: string;
  name: string;
  kind: string;
  amount: number;
  month: string;
  note?: string;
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

function set(next: Partial<State>) {
  state = { ...state, ...next };
  subs.forEach((f) => f());
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const COL: Record<string, string> = {
  desc: "description",
  limit: "credit_limit",
  dueDay: "due_day",
  closingDay: "closing_day",
  invoiceMonth: "invoice_month",
  paidInvoices: "paid_invoices",
  paidMonths: "paid_months",
  cardId: "card_id",
  targetAmount: "target_amount",
  savedAmount: "saved_amount",
};
const toDb = (o: object) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [COL[k] ?? k, v]));

const fromIncome = (r: Row): Income => ({
  id: r.id,
  desc: r.description,
  amount: Number(r.amount),
  month: r.month,
  recurring: Boolean(r.recurring) || /sal[aá]rio/i.test(String(r.description ?? "")),
});
const fromBill = (r: Row): Bill => ({
  id: r.id,
  desc: r.description,
  amount: Number(r.amount),
  category: r.category,
  due: r.due,
  paid: r.paid,
  installments: r.installments ? Number(r.installments) : 1,
  recurring: Boolean(r.recurring) || r.category === "Assinaturas",
  paidMonths: r.paid_months && typeof r.paid_months === "object" ? r.paid_months : {},
});
const fromTransfer = (r: Row): Transfer => ({ id: r.id, person: r.person, amount: Number(r.amount), date: r.date, done: r.done });
const fromCard = (r: Row): Card => ({
  id: r.id,
  name: r.name,
  limit: Number(r.credit_limit),
  dueDay: r.due_day,
  closingDay: r.closing_day ?? 28,
  invoiceMonth: r.invoice_month ?? undefined,
  last4: r.last4 ?? undefined,
  kind: r.kind === "meal" ? "meal" : "credit",
  paidInvoices: r.paid_invoices && typeof r.paid_invoices === "object" ? r.paid_invoices : {},
});
const fromPurchase = (r: Row): Purchase => ({
  id: r.id,
  cardId: r.card_id,
  desc: r.description,
  amount: Number(r.amount),
  installments: r.installments,
  month: r.month,
  category: r.category,
  recurring: Boolean(r.recurring),
  paidMonths: r.paid_months && typeof r.paid_months === "object" ? r.paid_months : {},
});
const fromInvestment = (r: Row): Investment => ({
  id: r.id,
  name: r.name,
  kind: r.kind || "Caixinha",
  amount: Number(r.amount),
  month: r.month,
  note: r.note ?? undefined,
});
const fromWish = (r: Row): Wish => ({
  id: r.id,
  title: r.title,
  targetAmount: Number(r.target_amount),
  savedAmount: Number(r.saved_amount),
  category: r.category || "Outros",
  completed: Boolean(r.completed),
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
        cards: (c.data ?? []).map(fromCard),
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
    persist(() => supabase.from(k).update(toDb(patch)).eq("id", id));
  },
  remove<K extends keyof Data>(k: K, id: string) {
    const next = { ...state.data, [k]: (state.data[k] as { id: string }[]).filter((x) => x.id !== id) } as Data;
    if (k === "cards") next.purchases = next.purchases.filter((p) => p.cardId !== id);
    set({ data: next });
    persist(() => supabase.from(k).delete().eq("id", id));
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
  togglePurchasePaid(purchaseId: string, month: string) {
    const purchase = state.data.purchases.find((p) => p.id === purchaseId);
    if (!purchase) return;
    const nextPaid = !isPurchasePaid(purchase, month);
    const nextMap: Record<string, boolean> = { ...(purchase.paidMonths ?? {}) };
    if (nextPaid) nextMap[month] = true;
    else delete nextMap[month];
    actions.update("purchases", purchaseId, { paidMonths: nextMap });
  },
  toggleInvoicePaid(cardId: string, month: string) {
    const card = state.data.cards.find((c) => c.id === cardId);
    if (!card || card.kind === "meal") return;
    const key = `${cardId}:${month}`;
    const nextMap: Record<string, boolean> = { ...(card.paidInvoices ?? {}) };
    const markAllPaid = !nextMap[key];
    if (markAllPaid) nextMap[key] = true;
    else delete nextMap[key];

    const updatedPurchases = state.data.purchases.map((p) => {
      if (p.cardId !== cardId || installmentIn(p, month) <= 0) return p;
      const pMap: Record<string, boolean> = { ...(p.paidMonths ?? {}) };
      if (markAllPaid) pMap[month] = true;
      else delete pMap[month];
      return { ...p, paidMonths: pMap };
    });

    set({
      data: {
        ...state.data,
        cards: state.data.cards.map((c) => (c.id === cardId ? { ...c, paidInvoices: nextMap } : c)),
        purchases: updatedPurchases,
      },
    });

    const run = async () => {
      const cardRes = await supabase.from("cards").update(toDb({ paidInvoices: nextMap })).eq("id", cardId);
      if (cardRes.error) return { error: cardRes.error };
      const targets = updatedPurchases.filter((p) => p.cardId === cardId && installmentIn(p, month) > 0);
      for (const p of targets) {
        const pRes = await supabase.from("purchases").update(toDb({ paidMonths: p.paidMonths ?? {} })).eq("id", p.id);
        if (pRes.error) return { error: pRes.error };
      }
      return { error: null };
    };

    persist(run);
  },
  moveToPaidBill(p: Purchase, month: string) {
    const partAmount = p.recurring ? p.amount : Math.round((p.amount / p.installments) * 100) / 100;
    const todaySP = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const dueDate = todaySP.startsWith(month) ? todaySP : `${month}-01`;

    const bill: Bill = {
      id: uid(),
      desc: !p.recurring && p.installments > 1 ? `${p.desc} (${monthDiff(p.month, month) + 1}/${p.installments})` : p.desc,
      amount: partAmount,
      category: p.category || "Outros",
      due: dueDate,
      paid: true,
      installments: 1,
      recurring: false,
      paidMonths: { [month]: true },
    };

    if (p.recurring) {
      set({ data: { ...state.data, bills: [bill, ...state.data.bills] } });
      persist(() => supabase.from("bills").insert(toDb(bill)));
      return;
    }

    const remainingInstallments = p.installments - 1;
    const nextPurchases = remainingInstallments <= 0
      ? state.data.purchases.filter((x) => x.id !== p.id)
      : state.data.purchases.map((x) => {
          if (x.id !== p.id) return x;
          const nextAmount = Math.round((p.amount - partAmount) * 100) / 100;
          return { ...x, amount: nextAmount, installments: remainingInstallments, month: addMonths(p.month, 1) };
        });

    set({ data: { ...state.data, bills: [bill, ...state.data.bills], purchases: nextPurchases } });

    const run = async () => {
      const ins = await supabase.from("bills").insert(toDb(bill));
      if (ins.error) return { error: ins.error };
      if (remainingInstallments <= 0) {
        return await supabase.from("purchases").delete().eq("id", p.id);
      }
      const nextAmount = Math.round((p.amount - partAmount) * 100) / 100;
      return await supabase
        .from("purchases")
        .update(toDb({ amount: nextAmount, installments: remainingInstallments, month: addMonths(p.month, 1) }))
        .eq("id", p.id);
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
export function isPurchasePaid(p: Purchase, month: string): boolean {
  return Boolean(p.paidMonths?.[month]);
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
export function isInvoicePaid(card: Card, month: string, d?: Data): boolean {
  if (card.kind === "meal") return false;
  if (card.paidInvoices?.[`${card.id}:${month}`]) return true;
  if (!d) return false;
  const items = d.purchases.filter((p) => p.cardId === card.id && installmentIn(p, month) > 0);
  return items.length > 0 && items.every((p) => isPurchasePaid(p, month));
}
export function invoicePending(d: Data, cardId: string, month: string): number {
  const card = d.cards.find((c) => c.id === cardId);
  if (!card || card.kind === "meal") return 0;
  if (card.paidInvoices?.[`${card.id}:${month}`]) return 0;
  return d.purchases
    .filter((p) => p.cardId === cardId && !isPurchasePaid(p, month))
    .reduce((s, p) => s + installmentIn(p, month), 0);
}
export function installmentIn(p: Purchase, month: string) {
  const diff = monthDiff(p.month, month);
  if (diff < 0) return 0;
  if (p.recurring) return p.amount;
  return diff < p.installments ? p.amount / p.installments : 0;
}
export function invoice(d: Data, cardId: string | null, month: string) {
  return d.purchases
    .filter((p) => {
      if (isMealCard(d, p.cardId)) return false;
      return !cardId || p.cardId === cardId;
    })
    .reduce((s, p) => s + installmentIn(p, month), 0);
}
export function mealSpentInMonth(d: Data, cardId: string, month: string) {
  return d.purchases
    .filter((p) => p.cardId === cardId && p.month === month)
    .reduce((s, p) => s + p.amount, 0);
}
export function mealAvailableInMonth(d: Data, card: Card, month: string): { available: number; carryover: number; spent: number; budget: number } {
  const baseRecharge = card.limit;
  const monthsToWalk = Array.from(new Set(
    d.purchases
      .filter((p) => p.cardId === card.id && p.month < month)
      .map((p) => p.month)
  )).sort();

  let carryover = 0;
  if (monthsToWalk.length > 0) {
    let cursor = monthsToWalk[0]!;
    while (cursor < month) {
      const spentPrev = mealSpentInMonth(d, card.id, cursor);
      const availPrev = baseRecharge + carryover - spentPrev;
      carryover = Math.max(0, Math.round(availPrev * 100) / 100);
      cursor = addMonths(cursor, 1);
    }
  }

  const spent = mealSpentInMonth(d, card.id, month);
  const budget = Math.round((baseRecharge + carryover) * 100) / 100;
  const available = Math.round((budget - spent) * 100) / 100;
  return { available, carryover, spent, budget };
}
export function usedLimit(d: Data, cardId: string, month: string) {
  return d.purchases.filter((p) => p.cardId === cardId).reduce((s, p) => {
    if (p.recurring) return s + p.amount;
    let t = 0;
    for (let i = 0; i < p.installments; i++) if (monthDiff(month, addMonths(p.month, i)) >= 0) t += p.amount / p.installments;
    return s + t;
  }, 0);
}
export function summary(d: Data, month: string) {
  const income = d.incomes.filter((i) => incomeInMonth(i, month)).reduce((s, i) => s + i.amount, 0);
  const bills = d.bills.filter((b) => billInstallmentNum(b, month) > 0);
  const billsTotal = bills.reduce((s, b) => s + b.amount, 0);
  const billsPending = bills.filter((b) => !isBillPaid(b, month)).reduce((s, b) => s + b.amount, 0);
  const cards = invoice(d, null, month);
  const cardsPending = d.cards
    .filter((c) => c.kind !== "meal")
    .reduce((s, c) => s + invoicePending(d, c.id, month), 0);
  const pendingTotal = billsPending + cardsPending;
  const transfers = d.transfers.filter((t) => t.date.startsWith(month));
  const transfersTotal = transfers.reduce((s, t) => s + t.amount, 0);
  const transfersPending = transfers.filter((t) => !t.done).reduce((s, t) => s + t.amount, 0);
  const expenses = billsTotal + cards;
  const piggyTotal = d.investments.reduce((s, inv) => s + inv.amount, 0);
  return {
    income,
    billsTotal,
    billsPending,
    cards,
    cardsPending,
    pendingTotal,
    expenses,
    transfersTotal,
    transfersPending,
    transfersCount: transfers.length,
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
  return new Date(y!, mo! - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
};
export const CATEGORIES = ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Assinaturas", "Empréstimo", "Outros"];
export const INVESTMENT_KINDS = ["Caixinha", "Fundo", "Tesouro / CDB", "Reserva", "Outro"];