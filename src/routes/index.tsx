import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  Check,
  CreditCard,
  Landmark,
  Plus,
  Receipt,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BalanceOverTimeAreaCard,
  CategoryRankingBars,
  IncomeVsExpensesChart,
  WhereMoneyWentDonut,
  type BalanceSeriesPoint,
  type CategorySlice,
  type SixMonthBarPoint,
} from "@/components/vn/dashboard-charts";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import {
  Btn,
  CardBox,
  CardLimitBar,
  Empty,
  Field,
  Kpi,
  Modal,
  PaidBadge,
  Progress,
  RowActionsMenu,
} from "@/components/vn/ui";
import {
  loadBalanceAdjustments,
  loadBalanceAnchor,
  saveBalanceAdjustments,
} from "@/lib/balance-config";
import { purchaseBaseInvoiceMonth } from "@/lib/card-cycle";
import {
  computeCarryOverChain,
  formatMoney,
  semanticAmountTone,
  type MonthBalanceAdjustment,
  type MonthlyBalanceFlow,
} from "@/lib/format-and-carry";
import {
  actions,
  addMonths,
  billDiscountInMonth,
  billEffectiveAmount,
  billEndMonth,
  billInstallmentNum,
  billRemainingAmount,
  CATEGORIES,
  incomeInMonth,
  installmentIn,
  invoice,
  invoicePending,
  isBillPaid,
  isInvoicePaid,
  isMealCard,
  isPurchasePaid,
  isRecurringBill,
  isRecurringIncome,
  isRecurringTransfer,
  isTransferDone,
  mealAvailableInMonth,
  monthDiff,
  monthLabel,
  purchaseGrossInMonth,
  purchaseRefundInMonth,
  shortMonthLabel,
  summary,
  toBrl,
  transferDiscountInMonth,
  transferEffectiveAmount,
  transferEndMonth,
  transferInstallmentNum,
  transferRemainingAmount,
  usedLimit,
  useVn,
  type Bill,
  type Card,
  type Data,
  type Purchase,
  type Transfer,
} from "@/lib/vn-store";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "VnFinanças — Dashboard" }] }),
  component: () => (
    <Shell title="Visão geral">
      <Dashboard />
    </Shell>
  ),
});

const CATEGORY_COLORS = [
  "#38bdf8",
  "#10b981",
  "#f59e0b",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#94a3b8",
];

function collectMonths(data: Data, currentMonth: string, startMonth: string): string[] {
  const months = new Set<string>([currentMonth, startMonth]);
  for (const i of data.incomes) if (i.month) months.add(i.month);
  for (const b of data.bills) if (b.due?.length >= 7) months.add(b.due.slice(0, 7));
  for (const t of data.transfers) if (t.date?.length >= 7) months.add(t.date.slice(0, 7));
  for (const p of data.purchases) {
    if (p.month) months.add(p.month);
    if (p.cycleMonth) months.add(p.cycleMonth);
  }
  const sorted = Array.from(months).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
  const minM = sorted[0] ?? startMonth;
  const lastSorted = sorted[sorted.length - 1] ?? currentMonth;
  const maxM = currentMonth > lastSorted ? currentMonth : lastSorted;

  const expanded = new Set<string>(sorted);
  let cursor = minM;
  let guard = 0;
  while (cursor <= maxM && guard < 120) {
    expanded.add(cursor);
    cursor = addMonths(cursor, 1);
    guard += 1;
  }
  return Array.from(expanded).sort();
}

function buildMonthFlow(data: Data, m: string): MonthlyBalanceFlow {
  const s = summary(data, m);
  const monthBills = data.bills.filter((b) => billInstallmentNum(b, m) > 0);
  const paidBills = monthBills
    .filter((b) => isBillPaid(b, m))
    .reduce((acc, b) => acc + billEffectiveAmount(b, m), 0);

  const monthTransfers = data.transfers.filter((t) => transferInstallmentNum(t, m) > 0);
  const doneTransfers = monthTransfers
    .filter((t) => isTransferDone(t, m))
    .reduce((acc, t) => acc + transferEffectiveAmount(t, m), 0);

  const creditCards = data.cards.filter((c) => c.kind !== "meal");
  const paidCards = creditCards.reduce((acc, c) => {
    const inv = invoice(data, c.id, m);
    const pending = invoicePending(data, c.id, m);
    const paidPart = Math.max(0, Math.round((inv - pending) * 100) / 100);
    return acc + paidPart;
  }, 0);

  return {
    month: m,
    realizedIncome: s.income,
    realizedBills: paidBills,
    realizedCards: paidCards,
    realizedTransfers: doneTransfers,
    projectedIncome: s.income,
    projectedBills: s.billsTotal,
    projectedCards: s.cards,
    projectedTransfers: s.transfersTotal,
  };
}

function Dashboard() {
  const { data, month, hide, currency, rate, rateLive } = useVn();
  const f = useForm();
  const s = summary(data, month);
  const sym = currency === "EUR" ? "€" : "R$";
  const fromBrl = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const money = (v: number, showPlus = false) => formatMoney(v, { hide, currency, rate, showPlus });

  const incomeMonths = data.incomes.map((i) => i.month).filter((m): m is string => Boolean(m));
  const anchor = loadBalanceAnchor(incomeMonths, month);

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [adjustments, setAdjustments] = useState<Record<string, MonthBalanceAdjustment>>(() =>
    loadBalanceAdjustments(),
  );
  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [openingInput, setOpeningInput] = useState("");
  const [openingNote, setOpeningNote] = useState("");

  const [discountModal, setDiscountModal] = useState<{
    kind: "bill" | "transfer";
    id: string;
    desc: string;
    baseAmount: number;
    currentDiscount: number;
  } | null>(null);
  const [discountInput, setDiscountInput] = useState("");

  const [refundModal, setRefundModal] = useState<{
    kind: "purchase" | "invoice";
    id: string;
    desc: string;
    baseAmount: number;
    currentRefund: number;
  } | null>(null);
  const [refundInput, setRefundInput] = useState("");

  const [moveModal, setMoveModal] = useState<{ purchase: Purchase; partAmount: number } | null>(null);

  useEffect(() => {
    saveBalanceAdjustments(adjustments);
  }, [adjustments]);

  const months = collectMonths(data, month, anchor.startMonth);
  const flows = months.map((m) => buildMonthFlow(data, m));
  const carry = computeCarryOverChain(flows, anchor, adjustments, month);

  const incomes = data.incomes.filter((i) => incomeInMonth(i, month));
  const bills = data.bills.filter((b) => billInstallmentNum(b, month) > 0);
  const transfers = data.transfers.filter((t) => transferInstallmentNum(t, month) > 0);
  const creditCards = data.cards.filter((c) => c.kind !== "meal");
  const mealCards = data.cards.filter((c) => c.kind === "meal");
  const totalLimit = creditCards.reduce((acc, c) => acc + c.limit, 0);
  const totalUsed = creditCards.reduce((acc, c) => acc + usedLimit(data, c.id, month), 0);
  const limitPct = totalLimit > 0 ? Math.round((totalUsed / totalLimit) * 100) : 0;

  const visibleBills = selectedCategory ? bills.filter((b) => b.category === selectedCategory) : bills;
  const visibleTransfers = selectedCategory
    ? transfers.filter((t) => (t.category || "Outros") === selectedCategory)
    : transfers;

  const byCat = CATEGORIES.map((cat) => {
    const fromBills = bills.filter((b) => b.category === cat).reduce((acc, b) => acc + billEffectiveAmount(b, month), 0);
    const fromTransfers = transfers
      .filter((t) => (t.category || "Outros") === cat)
      .reduce((acc, t) => acc + transferEffectiveAmount(t, month), 0);
    const fromCards = data.purchases
      .filter((p) => !isMealCard(data, p.cardId) && p.category === cat)
      .reduce((acc, p) => acc + installmentIn(p, month), 0);
    return { cat, total: fromBills + fromTransfers + fromCards };
  })
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total);
  const maxCat = byCat[0]?.total ?? 1;

  const categorySlices: CategorySlice[] = useMemo(() => {
    const prevMonth = addMonths(month, -1);
    return CATEGORIES.map((cat, idx) => {
      const curBills = bills
        .filter((b) => b.category === cat)
        .reduce((a, b) => a + billEffectiveAmount(b, month), 0);
      const curTr = transfers
        .filter((t) => (t.category || "Outros") === cat)
        .reduce((a, t) => a + transferEffectiveAmount(t, month), 0);
      const curCards = data.purchases
        .filter((p) => !isMealCard(data, p.cardId) && p.category === cat)
        .reduce((a, p) => a + installmentIn(p, month), 0);

      const prevBills = data.bills
        .filter((b) => billInstallmentNum(b, prevMonth) > 0 && b.category === cat)
        .reduce((a, b) => a + billEffectiveAmount(b, prevMonth), 0);
      const prevTr = data.transfers
        .filter((t) => transferInstallmentNum(t, prevMonth) > 0 && (t.category || "Outros") === cat)
        .reduce((a, t) => a + transferEffectiveAmount(t, prevMonth), 0);
      const prevCards = data.purchases
        .filter((p) => !isMealCard(data, p.cardId) && p.category === cat)
        .reduce((a, p) => a + installmentIn(p, prevMonth), 0);

      return {
        category: cat,
        total: curBills + curTr + curCards,
        prevTotal: prevBills + prevTr + prevCards,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length]!,
      };
    })
      .filter((x) => x.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [data, bills, transfers, month]);

  const sixMonthPoints: SixMonthBarPoint[] = useMemo(() => {
    return [-4, -3, -2, -1, 0, 1].map((offset) => {
      const m = addMonths(month, offset);
      const ms = summary(data, m);
      return {
        month: m,
        income: ms.income,
        expenses: ms.expenses + ms.transfersTotal,
        isCurrent: offset === 0,
        isProjected: offset > 0,
        beforeStart: m < anchor.startMonth,
      };
    });
  }, [data, month, anchor.startMonth]);

  const balanceSeries: BalanceSeriesPoint[] = useMemo(() => {
    return [-4, -3, -2, -1, 0].map((offset) => {
      const m = addMonths(month, offset);
      const mMonths = collectMonths(data, m, anchor.startMonth);
      const mFlows = mMonths.map((mm) => buildMonthFlow(data, mm));
      const res = computeCarryOverChain(mFlows, anchor, adjustments, m);
      return {
        month: m,
        balance: res.accumulatedUntilHere,
        isSelected: offset === 0,
        beforeStart: res.beforeStartMonth,
      };
    });
  }, [data, month, anchor, adjustments]);

  function openCarryModal() {
    const current = carry.manualAdjustment ? carry.manualAdjustment.manualOpeningBalance : carry.autoOpeningBalance;
    setOpeningInput(String(fromBrl(current)));
    setOpeningNote(carry.manualAdjustment?.note ?? "");
    setOpeningModalOpen(true);
  }

  function submitCarryAdjustment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = Number(String(openingInput).replace(",", "."));
    if (!Number.isFinite(parsed)) return;
    const brlVal = Math.round(toBrl(parsed) * 100) / 100;
    setAdjustments((prev) => ({
      ...prev,
      [month]: {
        month,
        manualOpeningBalance: brlVal,
        note: openingNote.trim() || "Ajuste manual",
        autoOpeningSnapshot: carry.autoOpeningBalance,
        updatedAt: new Date().toISOString(),
      },
    }));
    setOpeningModalOpen(false);
  }

  function clearCarryAdjustment() {
    setAdjustments((prev) => {
      const next = { ...prev };
      delete next[month];
      return next;
    });
    setOpeningModalOpen(false);
  }

  function openBillDiscount(b: Bill) {
    const cur = billDiscountInMonth(b, month);
    setDiscountInput(String(fromBrl(cur)));
    setDiscountModal({ kind: "bill", id: b.id, desc: b.desc, baseAmount: b.amount, currentDiscount: cur });
  }

  function openTransferDiscount(t: Transfer) {
    const cur = transferDiscountInMonth(t, month);
    setDiscountInput(String(fromBrl(cur)));
    setDiscountModal({ kind: "transfer", id: t.id, desc: t.desc || t.person, baseAmount: t.amount, currentDiscount: cur });
  }

  function submitDiscount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!discountModal) return;
    const val = Math.max(0, Number(String(discountInput).replace(",", ".")) || 0);
    const brlVal = toBrl(val);
    if (discountModal.kind === "bill") actions.setBillDiscount(discountModal.id, month, brlVal);
    else actions.setTransferDiscount(discountModal.id, month, brlVal);
    setDiscountModal(null);
  }

  function openPurchaseRefund(p: Purchase) {
    const gross = p.recurring ? p.amount : purchaseGrossInMonth(p, month);
    const cur = purchaseRefundInMonth(p, month);
    setRefundInput(String(fromBrl(cur)));
    setRefundModal({ kind: "purchase", id: p.id, desc: p.desc, baseAmount: gross, currentRefund: cur });
  }

  function openInvoiceRefund(c: Card) {
    const cur = Number(c.invoiceRefundsByMonth?.[month] ?? 0);
    const grossInv = invoice(data, c.id, month) + cur;
    setRefundInput(String(fromBrl(cur)));
    setRefundModal({ kind: "invoice", id: c.id, desc: `Fatura ${c.name}`, baseAmount: grossInv, currentRefund: cur });
  }

  function submitRefund(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!refundModal) return;
    const val = Math.max(0, Number(String(refundInput).replace(",", ".")) || 0);
    const brlVal = toBrl(val);
    if (refundModal.kind === "purchase") actions.setPurchaseRefund(refundModal.id, month, brlVal);
    else actions.setInvoiceRefund(refundModal.id, month, brlVal);
    setRefundModal(null);
  }

  const openingTone = semanticAmountTone(carry.openingBalance);
  const currentTone = semanticAmountTone(carry.currentFreeBalance);
  const projectedTone = semanticAmountTone(carry.projectedFreeBalance);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">Visão geral</h1>
          <p className="text-[13.5px] text-slate-300">
            Resumo de {monthLabel(month)} · Contagem desde {monthLabel(carry.startMonth)} ·{" "}
            <span className="tabular-nums text-slate-200">
              € 1 = {rate.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} BRL
            </span>
            <span className={`ml-1.5 text-[11px] ${rateLive ? "text-success" : "text-slate-400"}`}>
              {rateLive ? "ao vivo" : "estimada"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("bill")}>
            <Plus className="h-4 w-4" />
            Nova conta
          </Btn>
        </div>
      </div>

      <CardBox
        title="Saldo que veio do mês passado"
        sub={
          carry.beforeStartMonth
            ? `Mês anterior à data-base (${monthLabel(carry.startMonth)}) — não conta metas, reserva e benefício`
            : carry.manualAdjustment
              ? `Ajuste manual (${carry.manualAdjustment.note}) · Não conta metas, reserva e benefício`
              : "Não conta metas, reserva e benefício"
        }
        icon={<Landmark className="h-4 w-4" />}
        className="mb-6"
        action={
          <Btn variant="ghost" onClick={openCarryModal}>
            Ajustar saldo anterior
          </Btn>
        }
      >
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
            <p className="text-[12px] text-slate-400">
              {carry.isStartMonth ? "Saldo inicial do mês" : "Saldo que veio do mês passado"}
            </p>
            <p
              className={`mt-1 tabular-nums text-base font-semibold ${
                openingTone === "bad" ? "text-destructive" : openingTone === "ok" ? "text-success" : "text-foreground"
              }`}
            >
              {money(carry.openingBalance, carry.openingBalance > 0)}
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
            <p className="text-[12px] text-slate-400">Rendas do mês</p>
            <p className="mt-1 tabular-nums text-base font-semibold text-foreground">{money(s.income)}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
            <p className="text-[12px] text-slate-400">Pago / enviado no mês</p>
            <p className="mt-1 tabular-nums text-base font-semibold text-foreground">{money(carry.realizedOut)}</p>
          </div>
          <div className="rounded-xl border border-border bg-muted/50 p-3">
            <p className="text-[12px] text-slate-300">Saldo livre atual</p>
            <p
              className={`mt-1 tabular-nums text-base font-semibold ${
                currentTone === "bad" ? "text-destructive" : currentTone === "ok" ? "text-success" : "text-foreground"
              }`}
            >
              {money(carry.currentFreeBalance)}
            </p>
          </div>
        </div>
      </CardBox>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Rendas do mês"
          value={money(s.income)}
          hint={`${incomes.length} ${incomes.length === 1 ? "fonte ativa" : "fontes ativas"}`}
          icon={<Wallet className="h-4 w-4" />}
        />
        <Kpi
          label="Despesas do mês"
          value={money(s.expenses)}
          hint={`Contas ${money(s.billsTotal)} · Faturas ${money(s.cards)}`}
          tone="warning"
          icon={<Receipt className="h-4 w-4" />}
        />
        <Kpi
          label="Saldo livre atual"
          value={money(carry.currentFreeBalance)}
          hint={`Pago/enviado: ${money(carry.realizedOut)}`}
          tone={currentTone}
          icon={<Landmark className="h-4 w-4" />}
        />
        <Kpi
          label="Saldo projetado do mês"
          value={money(carry.projectedFreeBalance)}
          hint={`Falta pagar: ${money(s.pendingTotal)}`}
          tone={projectedTone}
          icon={<TrendingUp className="h-4 w-4" />}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <CardBox
            title="Rendas"
            sub="Entradas do mês"
            icon={<Wallet className="h-4 w-4" />}
            action={
              <button
                type="button"
                onClick={() => f.open("income")}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-[13px] text-primary hover:bg-accent"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar
              </button>
            }
          >
            {incomes.length === 0 ? (
              <Empty
                icon={<Wallet className="h-5 w-5" />}
                title="Sem rendas neste mês"
                action={
                  <Btn variant="ghost" onClick={() => f.open("income")}>
                    Adicionar renda
                  </Btn>
                }
              >
                Cadastre sua entrada para acompanhar o saldo.
              </Empty>
            ) : (
              <ul className="divide-y divide-border">
                {incomes.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{i.desc}</p>
                      <p className="text-[12px] text-slate-400">
                        {isRecurringIncome(i) ? "Recorrente (mensal)" : `Referente a ${monthLabel(i.month)}`}
                      </p>
                    </div>
                    <span className="tabular-nums shrink-0 font-semibold text-foreground">{money(i.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBox>

          <CardBox
            title="Contas e assinaturas"
            sub={
              selectedCategory
                ? `Filtro: ${selectedCategory} · ${visibleBills.filter((b) => isBillPaid(b, month)).length} de ${visibleBills.length} pagas`
                : `${bills.filter((b) => isBillPaid(b, month)).length} de ${bills.length} pagas`
            }
            icon={<Receipt className="h-4 w-4" />}
            action={
              <Link to="/contas" className="inline-flex min-h-11 items-center px-2.5 text-[13px] text-primary hover:underline">
                Ver todas
              </Link>
            }
          >
            {visibleBills.length === 0 ? (
              <Empty
                icon={<Receipt className="h-5 w-5" />}
                title={selectedCategory ? `Sem contas em ${selectedCategory}` : "Nenhuma conta neste mês"}
                action={
                  selectedCategory ? (
                    <Btn variant="ghost" onClick={() => setSelectedCategory(null)}>
                      Limpar filtro
                    </Btn>
                  ) : (
                    <Btn variant="ghost" onClick={() => f.open("bill")}>
                      Nova conta
                    </Btn>
                  )
                }
              >
                {selectedCategory ? "Troque ou limpe a categoria selecionada." : "Contas e assinaturas aparecem aqui."}
              </Empty>
            ) : (
              <ul className="divide-y divide-border">
                {visibleBills.slice(0, 8).map((b) => {
                  const paid = isBillPaid(b, month);
                  const discount = billDiscountInMonth(b, month);
                  const effective = billEffectiveAmount(b, month);
                  const remaining = billRemainingAmount(b, month);
                  const num = billInstallmentNum(b, month);
                  const endM = billEndMonth(b);
                  const recurring = isRecurringBill(b);
                  return (
                    <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-medium">{b.desc}</p>
                          {paid && <PaidBadge label="Pago" />}
                        </div>
                        <p className="truncate text-[12px] text-slate-400">
                          {b.category} · vence dia {b.due.slice(8, 10) || "—"}
                          {recurring
                            ? ` · Mensal (${num}ª)`
                            : b.installments && b.installments > 1
                              ? ` · Parcela ${num}/${b.installments} (até ${endM ? shortMonthLabel(endM) : "—"})`
                              : ""}
                          {discount > 0 && ` · Abatimento ${money(discount)}`}
                          {!recurring && b.installments && b.installments > 1 && ` · Falta ${money(remaining)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="tabular-nums mr-1 font-medium">{money(effective)}</span>
                        <button
                          type="button"
                          onClick={() => actions.toggleBillPaid(b.id, month)}
                          aria-label={paid ? `Desmarcar ${b.desc}` : `Marcar ${b.desc} como paga`}
                          className={`grid h-11 w-11 place-items-center rounded-xl border ${
                            paid ? "border-success/40 bg-success/15 text-success" : "border-border text-slate-300 hover:bg-accent"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <RowActionsMenu
                          items={[
                            {
                              label: discount > 0 ? "Editar abatimento" : "Abater valor",
                              onClick: () => openBillDiscount(b),
                            },
                            {
                              label: paid ? "Marcar como pendente" : "Marcar como paga",
                              onClick: () => actions.toggleBillPaid(b.id, month),
                            },
                          ]}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBox>

          <CardBox
            title="Transferências e pessoas"
            sub={
              visibleTransfers.length === 0
                ? selectedCategory
                  ? `Sem transferências em ${selectedCategory}`
                  : "Nenhuma transferência neste mês"
                : `${visibleTransfers.filter((t) => isTransferDone(t, month)).length} de ${visibleTransfers.length} enviadas · Falta ${money(s.transfersPending)}`
            }
            icon={<ArrowLeftRight className="h-4 w-4" />}
            action={
              <button
                type="button"
                onClick={() => f.open("transfer")}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-[13px] text-primary hover:bg-accent"
              >
                <Plus className="h-3.5 w-3.5" />
                Registrar
              </button>
            }
          >
            {visibleTransfers.length === 0 ? (
              <Empty
                icon={<ArrowLeftRight className="h-5 w-5" />}
                title={selectedCategory ? `Sem transferências em ${selectedCategory}` : "Sem transferências neste mês"}
                action={
                  selectedCategory ? (
                    <Btn variant="ghost" onClick={() => setSelectedCategory(null)}>
                      Limpar filtro
                    </Btn>
                  ) : (
                    <Btn variant="ghost" onClick={() => f.open("transfer")}>
                      Registrar transferência
                    </Btn>
                  )
                }
              >
                Envios para pessoas aparecem aqui.
              </Empty>
            ) : (
              <ul className="divide-y divide-border">
                {visibleTransfers.slice(0, 8).map((t) => {
                  const done = isTransferDone(t, month);
                  const discount = transferDiscountInMonth(t, month);
                  const effective = transferEffectiveAmount(t, month);
                  const num = transferInstallmentNum(t, month);
                  const recurring = isRecurringTransfer(t);
                  return (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-medium">{t.person}</p>
                          {done && <PaidBadge label="Enviada" />}
                        </div>
                        <p className="truncate text-[12px] text-slate-400">
                          {t.desc || "Transferência"} · {t.category || "Outros"}
                          {recurring ? ` · Mensal (${num}ª)` : ""}
                          {discount > 0 && ` · Abatimento ${money(discount)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="tabular-nums mr-1 font-medium">{money(effective)}</span>
                        <button
                          type="button"
                          onClick={() => actions.toggleTransferDone(t.id, month)}
                          aria-label={done ? `Desmarcar ${t.person}` : `Marcar ${t.person} como enviada`}
                          className={`grid h-11 w-11 place-items-center rounded-xl border ${
                            done ? "border-success/40 bg-success/15 text-success" : "border-border text-slate-300 hover:bg-accent"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <RowActionsMenu
                          items={[
                            {
                              label: discount > 0 ? "Editar abatimento" : "Abater valor",
                              onClick: () => openTransferDiscount(t),
                            },
                            {
                              label: done ? "Marcar como pendente" : "Marcar como enviada",
                              onClick: () => actions.toggleTransferDone(t.id, month),
                            },
                          ]}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBox>

          <IncomeVsExpensesChart points={sixMonthPoints} hide={hide} currency={currency} rate={rate} />
        </div>

        <div className="space-y-4 lg:col-span-5">
          <CardBox
            title="Cartões e benefícios"
            sub={totalLimit > 0 ? `Crédito usado: ${money(totalUsed)} de ${money(totalLimit)}` : "Não conta metas, reserva e benefício"}
            icon={<CreditCard className="h-4 w-4" />}
            action={
              <Link to="/cartoes" className="inline-flex min-h-11 items-center px-2.5 text-[13px] text-primary hover:underline">
                Gerenciar
              </Link>
            }
          >
            {creditCards.length === 0 && mealCards.length === 0 ? (
              <Empty
                icon={<CreditCard className="h-5 w-5" />}
                title="Nenhum cartão cadastrado"
                action={
                  <Btn variant="ghost" onClick={() => f.open("card")}>
                    Novo cartão
                  </Btn>
                }
              >
                Adicione cartões ou benefícios.
              </Empty>
            ) : (
              <div className="space-y-4">
                {creditCards.length > 0 && (
                  <>
                    <CardLimitBar usedLabel={money(totalUsed)} limitLabel={money(totalLimit)} pct={limitPct} />
                    <div className="space-y-2.5">
                      {creditCards.map((c) => {
                        const inv = invoice(data, c.id, month);
                        const pending = invoicePending(data, c.id, month);
                        const invRefund = Number(c.invoiceRefundsByMonth?.[month] ?? 0);
                        const paid = isInvoicePaid(c, month, data);
                        const cardPurchases = data.purchases.filter(
                          (p) =>
                            p.cardId === c.id &&
                            (p.recurring || purchaseGrossInMonth(p, month) > 0) &&
                            (!selectedCategory || p.category === selectedCategory),
                        );

                        return (
                          <div key={c.id} className="rounded-xl border border-border/80 bg-muted/40 p-3">
                            <div className="flex items-center justify-between gap-2 text-sm font-medium">
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="truncate">{c.name}</span>
                                {paid && <PaidBadge label="Paga" />}
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="tabular-nums font-semibold text-warning">{money(inv)}</span>
                                <RowActionsMenu
                                  items={[
                                    { label: paid ? "Reabrir fatura" : "Marcar fatura paga", onClick: () => actions.toggleInvoicePaid(c.id, month) },
                                    { label: invRefund > 0 ? `Estorno (${money(invRefund)})` : "Estorno na fatura", onClick: () => openInvoiceRefund(c) },
                                  ]}
                                />
                              </div>
                            </div>
                            <p className="mt-0.5 text-[12px] text-slate-400">
                              Fechamento dia {c.closingDay ?? 28} · Vence dia {c.dueDay}
                              {!paid && pending > 0 && ` · Falta ${money(pending)}`}
                            </p>
                            {cardPurchases.length > 0 && (
                              <ul className="mt-2.5 space-y-1.5 border-t border-border/60 pt-2">
                                {cardPurchases.map((p) => {
                                  const checked = isPurchasePaid(p, month);
                                  const grossPart = p.recurring ? p.amount : purchaseGrossInMonth(p, month);
                                  const pRefund = purchaseRefundInMonth(p, month);
                                  const partAmount = Math.max(0, Math.round((grossPart - pRefund) * 100) / 100);
                                  const instNum = p.recurring ? 0 : monthDiff(purchaseBaseInvoiceMonth(p), month) + 1;
                                  return (
                                    <li key={p.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                                      <button
                                        type="button"
                                        onClick={() => actions.togglePurchasePaid(p.id, month)}
                                        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-1 text-left hover:bg-accent/60"
                                      >
                                        <span
                                          className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${
                                            checked ? "border-success bg-success/20 text-success" : "border-border text-transparent"
                                          }`}
                                        >
                                          <Check className="h-3 w-3" />
                                        </span>
                                        <span className="truncate text-slate-200">
                                          {p.desc}
                                          {p.recurring ? " (mensal)" : p.installments > 1 ? ` (${instNum}/${p.installments})` : ""}
                                        </span>
                                      </button>
                                      <div className="flex shrink-0 items-center gap-1">
                                        <span className="tabular-nums text-slate-200">{money(partAmount)}</span>
                                        <RowActionsMenu
                                          items={[
                                            { label: pRefund > 0 ? "Editar estorno" : "Estornar", onClick: () => openPurchaseRefund(p) },
                                            { label: "Abater na conta corrente", onClick: () => setMoveModal({ purchase: p, partAmount }) },
                                          ]}
                                        />
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {mealCards.length > 0 && (
                  <div className="space-y-2.5 border-t border-border/70 pt-3">
                    <p className="text-[12px] font-medium text-emerald-300">Benefícios recarregáveis (sem fatura)</p>
                    {mealCards.map((c) => {
                      const { available, spent, budget } = mealAvailableInMonth(data, c, month);
                      const pctMeal = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
                      const over90 = budget > 0 && spent / budget > 0.9;
                      return (
                        <div key={c.id} className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                          <div className="mb-1 flex items-center justify-between gap-2 text-sm font-medium">
                            <span className="truncate">{c.name}</span>
                            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs text-emerald-300">
                              Benefício
                            </span>
                          </div>
                          <p className="text-xs text-slate-200">
                            Saldo <strong className="tabular-nums text-success">{money(available)}</strong> · Gasto{" "}
                            <strong className="tabular-nums text-warning">{money(spent)}</strong>
                          </p>
                          <div className="mt-2">
                            <CardLimitBar usedLabel={money(spent)} limitLabel={money(budget)} pct={pctMeal} />
                            {over90 && (
                              <p className="mt-1 text-[11px] font-medium text-destructive">
                                Alerta: acima de 90% da recarga + saldo.
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </CardBox>

          <CardBox title="Gastos por categoria" sub="Distribuição no mês" icon={<Sparkles className="h-4 w-4" />}>
            {byCat.length === 0 ? (
              <Empty icon={<Sparkles className="h-5 w-5" />} title="Sem gastos no mês">
                As categorias aparecem com novos lançamentos.
              </Empty>
            ) : (
              <div className="space-y-3">
                {byCat.map((x) => (
                  <button
                    key={x.cat}
                    type="button"
                    onClick={() => setSelectedCategory(selectedCategory === x.cat ? null : x.cat)}
                    className={`block w-full rounded-xl p-1.5 text-left transition ${
                      selectedCategory === x.cat ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="mb-1 flex justify-between text-[13px]">
                      <span className="truncate text-slate-200">{x.cat}</span>
                      <span className="tabular-nums text-slate-300">{money(x.total)}</span>
                    </div>
                    <Progress pct={(x.total / maxCat) * 100} />
                  </button>
                ))}
              </div>
            )}
          </CardBox>
        </div>
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <WhereMoneyWentDonut
            slices={categorySlices}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            hide={hide}
            currency={currency}
            rate={rate}
          />
        </div>
        <div className="lg:col-span-4">
          <BalanceOverTimeAreaCard points={balanceSeries} hide={hide} currency={currency} rate={rate} />
        </div>
        <div className="lg:col-span-3">
          <CategoryRankingBars
            slices={categorySlices}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            hide={hide}
            currency={currency}
            rate={rate}
          />
        </div>
      </section>

      <Modal open={openingModalOpen} onClose={() => setOpeningModalOpen(false)} title={`Saldo anterior — ${monthLabel(month)}`}>
        <form onSubmit={submitCarryAdjustment}>
          <p className="mb-3 text-[13px] text-slate-300">
            Cálculo do mês: <strong className="text-foreground">{money(carry.autoOpeningBalance)}</strong>.
          </p>
          <Field label={`Saldo anterior manual (${sym})`}>
            <input
              type="number"
              step="0.01"
              value={openingInput}
              onChange={(e) => setOpeningInput(e.target.value)}
              className="vn-input tabular-nums"
              required
            />
          </Field>
          <Field label="Observação">
            <input
              value={openingNote}
              onChange={(e) => setOpeningNote(e.target.value)}
              placeholder="Ex.: conferência do extrato"
              className="vn-input"
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            {carry.manualAdjustment && (
              <Btn type="button" variant="ghost" onClick={clearCarryAdjustment}>
                Voltar ao calculado
              </Btn>
            )}
            <Btn type="button" variant="ghost" onClick={() => setOpeningModalOpen(false)} className="flex-1">
              Cancelar
            </Btn>
            <Btn type="submit" className="flex-1">
              Salvar ajuste
            </Btn>
          </div>
        </form>
      </Modal>

      <Modal open={!!discountModal} onClose={() => setDiscountModal(null)} title={discountModal ? `Abater em ${discountModal.desc}` : "Abater valor"}>
        {discountModal && (
          <form onSubmit={submitDiscount}>
            <Field label={`Valor abatido (${sym})`}>
              <input
                type="number"
                step="0.01"
                min="0"
                max={fromBrl(discountModal.baseAmount)}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="vn-input tabular-nums"
                required
              />
            </Field>
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setDiscountModal(null)} className="flex-1">
                Cancelar
              </Btn>
              <Btn type="submit" className="flex-1">
                Salvar abatimento
              </Btn>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!refundModal} onClose={() => setRefundModal(null)} title={refundModal ? `Estorno — ${refundModal.desc}` : "Estorno"}>
        {refundModal && (
          <form onSubmit={submitRefund}>
            <Field label={`Valor estornado (${sym})`}>
              <input
                type="number"
                step="0.01"
                min="0"
                value={refundInput}
                onChange={(e) => setRefundInput(e.target.value)}
                className="vn-input tabular-nums"
                required
              />
            </Field>
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setRefundModal(null)} className="flex-1">
                Cancelar
              </Btn>
              <Btn type="submit" className="flex-1">
                Salvar estorno
              </Btn>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!moveModal} onClose={() => setMoveModal(null)} title="Abater parcela na conta corrente">
        {moveModal && (
          <div className="space-y-4">
            <p className="text-[13.5px] text-slate-200">
              Lançar <strong>{money(moveModal.partAmount)}</strong> de <strong>{moveModal.purchase.desc}</strong> como conta paga hoje?
            </p>
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setMoveModal(null)} className="flex-1">
                Cancelar
              </Btn>
              <Btn
                type="button"
                onClick={() => {
                  actions.moveToPaidBill(moveModal.purchase, month);
                  setMoveModal(null);
                }}
                className="flex-1"
              >
                Confirmar
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      {f.modal}
    </>
  );
}