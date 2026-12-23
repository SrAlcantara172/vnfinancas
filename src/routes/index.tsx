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
import { useEffect, useState, type FormEvent } from "react";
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
import { purchaseBaseInvoiceMonth } from "@/lib/card-cycle";
import {
  computeCarryOverChain,
  formatMoney,
  semanticAmountTone,
  type MonthBalanceAdjustment,
  type MonthlyFlow,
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

const CARRY_ADJ_STORAGE_KEY = "vnfinancas:month-carry-adjustments:v1";

function loadLocalCarryAdjustments(): Record<string, MonthBalanceAdjustment> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CARRY_ADJ_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, MonthBalanceAdjustment>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalCarryAdjustments(map: Record<string, MonthBalanceAdjustment>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CARRY_ADJ_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function collectCandidateMonths(data: Data, currentMonth: string): string[] {
  const months = new Set<string>([currentMonth]);
  for (const i of data.incomes) if (i.month) months.add(i.month);
  for (const b of data.bills) if (b.due?.length >= 7) months.add(b.due.slice(0, 7));
  for (const t of data.transfers) if (t.date?.length >= 7) months.add(t.date.slice(0, 7));
  for (const p of data.purchases) {
    if (p.month) months.add(p.month);
    if (p.cycleMonth) months.add(p.cycleMonth);
  }
  const sorted = Array.from(months).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
  if (sorted.length === 0) return [currentMonth];

  const expanded = new Set<string>(sorted);
  const start = sorted[0]!;
  let cursor = start;
  let guard = 0;
  while (cursor <= currentMonth && guard < 120) {
    expanded.add(cursor);
    cursor = addMonths(cursor, 1);
    guard += 1;
  }
  return Array.from(expanded).sort();
}

function Dashboard() {
  const { data, month, hide, currency, rate, rateLive } = useVn();
  const f = useForm();
  const s = summary(data, month);
  const sym = currency === "EUR" ? "€" : "R$";
  const fromBrl = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const money = (v: number, showPlus = false) =>
    formatMoney(v, { hide, currency, rate, showPlus });

  const [adjustments, setAdjustments] = useState<Record<string, MonthBalanceAdjustment>>(() =>
    loadLocalCarryAdjustments(),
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
    saveLocalCarryAdjustments(adjustments);
  }, [adjustments]);

  const candidateMonths = collectCandidateMonths(data, month);
  const monthlyFlows: MonthlyFlow[] = candidateMonths.map((m) => {
    const ms = summary(data, m);
    return {
      month: m,
      income: ms.income,
      billsTotal: ms.billsTotal,
      cardsTotal: ms.cards,
      transfersTotal: ms.transfersTotal,
    };
  });

  const carry = computeCarryOverChain(monthlyFlows, adjustments, month);
  const effectiveFree = carry.freeBalance;
  const effectiveExpectedInAccount = Math.round((carry.openingBalance + s.income - s.paidOutTotal) * 100) / 100;

  const incomes = data.incomes.filter((i) => incomeInMonth(i, month));
  const bills = data.bills.filter((b) => billInstallmentNum(b, month) > 0);
  const transfers = data.transfers.filter((t) => transferInstallmentNum(t, month) > 0);
  const creditCards = data.cards.filter((c) => c.kind !== "meal");
  const mealCards = data.cards.filter((c) => c.kind === "meal");
  const totalLimit = creditCards.reduce((acc, c) => acc + c.limit, 0);
  const totalUsed = creditCards.reduce((acc, c) => acc + usedLimit(data, c.id, month), 0);
  const limitPct = totalLimit > 0 ? Math.round((totalUsed / totalLimit) * 100) : 0;

  const byCat = CATEGORIES.map((cat) => {
    const fromBills = bills
      .filter((b) => b.category === cat)
      .reduce((acc, b) => acc + billEffectiveAmount(b, month), 0);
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

  function openCarryModal() {
    const currentVal = carry.manualAdjustment
      ? carry.manualAdjustment.manualOpeningBalance
      : carry.autoOpeningBalance;
    setOpeningInput(String(fromBrl(currentVal)));
    setOpeningNote(carry.manualAdjustment?.note ?? "");
    setOpeningModalOpen(true);
  }

  function submitCarryAdjustment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = Number(String(openingInput).replace(",", "."));
    if (!Number.isFinite(parsed)) return;
    const brlVal = Math.round(toBrl(parsed) * 100) / 100;
    const next: MonthBalanceAdjustment = {
      month,
      manualOpeningBalance: brlVal,
      note: openingNote.trim() || "Ajuste manual",
      autoOpeningSnapshot: carry.autoOpeningBalance,
      updatedAt: new Date().toISOString(),
    };
    setAdjustments((prev) => ({ ...prev, [month]: next }));
    setOpeningModalOpen(false);
  }

  function clearCarryAdjustment() {
    setAdjustments((prev) => {
      const copy = { ...prev };
      delete copy[month];
      return copy;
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
    setDiscountModal({
      kind: "transfer",
      id: t.id,
      desc: t.desc || t.person,
      baseAmount: t.amount,
      currentDiscount: cur,
    });
  }

  function submitDiscount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!discountModal) return;
    const val = Math.max(0, Number(String(discountInput).replace(",", ".")) || 0);
    const brlVal = toBrl(val);
    if (discountModal.kind === "bill") {
      actions.setBillDiscount(discountModal.id, month, brlVal);
    } else {
      actions.setTransferDiscount(discountModal.id, month, brlVal);
    }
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
    if (refundModal.kind === "purchase") {
      actions.setPurchaseRefund(refundModal.id, month, brlVal);
    } else {
      actions.setInvoiceRefund(refundModal.id, month, brlVal);
    }
    setRefundModal(null);
  }

  const expectedTone = semanticAmountTone(effectiveExpectedInAccount);
  const freeTone = semanticAmountTone(effectiveFree);
  const openingTone = semanticAmountTone(carry.openingBalance);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">Visão geral</h1>
          <p className="text-[13.5px] text-slate-300">
            Resumo de {monthLabel(month)} ·{" "}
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

      {/* Composição explícita do carry-over (sem misturar saldo anterior com rendas do mês) */}
      <CardBox
        title="Composição do saldo do mês"
        sub={
          carry.manualAdjustment
            ? `Ajuste manual ativo (${carry.manualAdjustment.note}) · Automático: ${money(carry.autoOpeningBalance)}`
            : "Carry-over automático (exclui metas, reservas e benefícios)"
        }
        icon={<Landmark className="h-4 w-4" />}
        className="mb-6"
        action={
          <Btn variant="ghost" onClick={openCarryModal}>
            Ajustar saldo anterior
          </Btn>
        }
      >
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
            <p className="text-[12px] text-slate-400">
              {carry.openingBalance < 0 ? "Saldo anterior negativo" : "Saldo anterior"}
            </p>
            <p
              className={`mt-1 tabular-nums text-base font-semibold ${
                openingTone === "bad"
                  ? "text-destructive"
                  : openingTone === "ok"
                    ? "text-success"
                    : "text-foreground"
              }`}
            >
              {money(carry.openingBalance, carry.openingBalance > 0)}
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
            <p className="text-[12px] text-slate-400">+ Rendas do mês</p>
            <p className="mt-1 tabular-nums text-base font-semibold text-foreground">{money(carry.income)}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
            <p className="text-[12px] text-slate-400">− Despesas</p>
            <p className="mt-1 tabular-nums text-base font-semibold text-foreground">{money(carry.expenses)}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
            <p className="text-[12px] text-slate-400">− Transferências</p>
            <p className="mt-1 tabular-nums text-base font-semibold text-foreground">{money(carry.transfers)}</p>
          </div>
          <div className="col-span-2 rounded-xl border border-border bg-muted/50 p-3 sm:col-span-1">
            <p className="text-[12px] text-slate-300">= Saldo acumulado até aqui</p>
            <p
              className={`mt-1 tabular-nums text-base font-semibold ${
                freeTone === "bad"
                  ? "text-destructive"
                  : freeTone === "ok"
                    ? "text-success"
                    : "text-foreground"
              }`}
            >
              {money(carry.accumulatedUntilHere)}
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
          label="Deveria ter em conta agora"
          value={money(effectiveExpectedInAccount)}
          hint={`Pago: ${money(s.paidOutTotal)} · Falta: ${money(s.pendingTotal)}`}
          tone={expectedTone}
          icon={<Landmark className="h-4 w-4" />}
        />
        <Kpi
          label="Saldo livre atual"
          value={money(effectiveFree)}
          hint={`Saldo acumulado até aqui · Anterior ${money(carry.openingBalance)}`}
          tone={freeTone}
          icon={<TrendingUp className="h-4 w-4" />}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <CardBox
            title="Rendas"
            sub="Entradas do mês (sem saldo anterior)"
            icon={<Wallet className="h-4 w-4" />}
            action={
              <button
                type="button"
                onClick={() => f.open("income")}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-[13px] text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
                Cadastre sua primeira entrada para acompanhar o saldo.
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
            sub={`${bills.filter((b) => isBillPaid(b, month)).length} de ${bills.length} pagas`}
            icon={<Receipt className="h-4 w-4" />}
            action={
              <Link
                to="/contas"
                className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-[13px] text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Ver todas
              </Link>
            }
          >
            {bills.length === 0 ? (
              <Empty
                icon={<Receipt className="h-5 w-5" />}
                title="Nenhuma conta neste mês"
                action={
                  <Btn variant="ghost" onClick={() => f.open("bill")}>
                    Nova conta
                  </Btn>
                }
              >
                Contas fixas, parcelas e assinaturas aparecem aqui.
              </Empty>
            ) : (
              <ul className="divide-y divide-border">
                {bills.slice(0, 8).map((b) => {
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
                        <div className="mr-1 text-right">
                          {discount > 0 && (
                            <span className="block text-[11px] text-slate-400 line-through">
                              {money(b.amount)}
                            </span>
                          )}
                          <span className="tabular-nums font-medium">{money(effective)}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => actions.toggleBillPaid(b.id, month)}
                          aria-label={paid ? `Desmarcar ${b.desc}` : `Marcar ${b.desc} como paga`}
                          className={`grid h-11 w-11 place-items-center rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            paid
                              ? "border-success/40 bg-success/15 text-success"
                              : "border-border text-slate-300 hover:bg-accent"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <RowActionsMenu
                          label={`Ações para ${b.desc}`}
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
              s.transfersCount === 0
                ? "Nenhuma transferência neste mês"
                : `${s.transfersDone} de ${s.transfersCount} enviadas · Falta ${money(s.transfersPending)}`
            }
            icon={<ArrowLeftRight className="h-4 w-4" />}
            action={
              <button
                type="button"
                onClick={() => f.open("transfer")}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-[13px] text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                Registrar
              </button>
            }
          >
            {transfers.length === 0 ? (
              <Empty
                icon={<ArrowLeftRight className="h-5 w-5" />}
                title="Sem transferências neste mês"
                action={
                  <Btn variant="ghost" onClick={() => f.open("transfer")}>
                    Registrar transferência
                  </Btn>
                }
              >
                Repasses e envios recorrentes aparecem aqui.
              </Empty>
            ) : (
              <ul className="divide-y divide-border">
                {transfers.slice(0, 8).map((t) => {
                  const done = isTransferDone(t, month);
                  const discount = transferDiscountInMonth(t, month);
                  const effective = transferEffectiveAmount(t, month);
                  const remaining = transferRemainingAmount(t, month);
                  const num = transferInstallmentNum(t, month);
                  const endM = transferEndMonth(t);
                  const recurring = isRecurringTransfer(t);
                  return (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-medium">{t.person}</p>
                          {done && <PaidBadge label="Enviada" />}
                        </div>
                        <p className="truncate text-[12px] text-slate-400">
                          {t.desc || "Transferência"} · {t.category || "Outros"} · dia {t.date.slice(8, 10) || "—"}
                          {recurring
                            ? ` · Mensal (${num}ª)`
                            : t.installments && t.installments > 1
                              ? ` · Parcela ${num}/${t.installments} (até ${endM ? shortMonthLabel(endM) : "—"})`
                              : ""}
                          {discount > 0 && ` · Abatimento ${money(discount)}`}
                          {!recurring && t.installments && t.installments > 1 && ` · Falta ${money(remaining)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="mr-1 text-right">
                          {discount > 0 && (
                            <span className="block text-[11px] text-slate-400 line-through">
                              {money(t.amount)}
                            </span>
                          )}
                          <span className="tabular-nums font-medium">{money(effective)}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => actions.toggleTransferDone(t.id, month)}
                          aria-label={done ? `Desmarcar ${t.person}` : `Marcar ${t.person} como enviada`}
                          className={`grid h-11 w-11 place-items-center rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            done
                              ? "border-success/40 bg-success/15 text-success"
                              : "border-border text-slate-300 hover:bg-accent"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <RowActionsMenu
                          label={`Ações para ${t.person}`}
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
        </div>

        <div className="space-y-4 lg:col-span-5">
          <CardBox
            title="Cartões e benefícios"
            sub={
              totalLimit > 0
                ? `Crédito usado: ${money(totalUsed)} de ${money(totalLimit)}`
                : "Crédito e benefícios separados"
            }
            icon={<CreditCard className="h-4 w-4" />}
            action={
              <Link
                to="/cartoes"
                className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-[13px] text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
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
                Adicione cartões de crédito ou benefícios recarregáveis.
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
                          (p) => p.cardId === c.id && (p.recurring || purchaseGrossInMonth(p, month) > 0),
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
                                  label={`Ações da fatura ${c.name}`}
                                  items={[
                                    {
                                      label: paid ? "Reabrir fatura" : "Marcar fatura paga",
                                      onClick: () => actions.toggleInvoicePaid(c.id, month),
                                    },
                                    {
                                      label: invRefund > 0 ? `Estorno (${money(invRefund)})` : "Registrar estorno na fatura",
                                      onClick: () => openInvoiceRefund(c),
                                    },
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
                                        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-1 text-left hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                      >
                                        <span
                                          className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${
                                            checked
                                              ? "border-success bg-success/20 text-success"
                                              : "border-border text-transparent"
                                          }`}
                                        >
                                          <Check className="h-3 w-3" />
                                        </span>
                                        <span className="truncate text-slate-200">
                                          {p.desc}
                                          {p.recurring
                                            ? " (mensal)"
                                            : p.installments > 1
                                              ? ` (${instNum}/${p.installments})`
                                              : ""}
                                          {pRefund > 0 ? ` · estorno ${money(pRefund)}` : ""}
                                        </span>
                                      </button>
                                      <div className="flex shrink-0 items-center gap-1">
                                        <span className="tabular-nums text-slate-200">{money(partAmount)}</span>
                                        <RowActionsMenu
                                          label={`Ações para ${p.desc}`}
                                          items={[
                                            {
                                              label: pRefund > 0 ? "Editar estorno" : "Estornar",
                                              onClick: () => openPurchaseRefund(p),
                                            },
                                            {
                                              label: "Abater na conta corrente",
                                              onClick: () => setMoveModal({ purchase: p, partAmount }),
                                            },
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
                              Benefício (sem fatura)
                            </span>
                          </div>
                          <p className="text-xs text-slate-200">
                            Benefício: saldo <strong className="tabular-nums text-success">{money(available)}</strong>, gasto no mês{" "}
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
                As categorias aparecem assim que houver lançamentos.
              </Empty>
            ) : (
              <div className="space-y-3">
                {byCat.map((x) => (
                  <div key={x.cat}>
                    <div className="mb-1 flex justify-between text-[13px]">
                      <span className="truncate text-slate-200">{x.cat}</span>
                      <span className="tabular-nums text-slate-300">{money(x.total)}</span>
                    </div>
                    <Progress pct={(x.total / maxCat) * 100} />
                  </div>
                ))}
              </div>
            )}
          </CardBox>
        </div>
      </section>

      {/* Modal Ajustar saldo anterior */}
      <Modal
        open={openingModalOpen}
        onClose={() => setOpeningModalOpen(false)}
        title={`Saldo anterior — ${monthLabel(month)}`}
      >
        <form onSubmit={submitCarryAdjustment}>
          <p className="mb-3 text-[13px] text-slate-300">
            Cálculo automático: <strong className="text-foreground">{money(carry.autoOpeningBalance)}</strong>.
            Informe um valor para sobrescrever apenas este mês sem apagar o histórico automático.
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
          <Field label="Observação do ajuste">
            <input
              value={openingNote}
              onChange={(e) => setOpeningNote(e.target.value)}
              placeholder="Ex.: conferência extrato bancário"
              className="vn-input"
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            {carry.manualAdjustment && (
              <Btn type="button" variant="ghost" onClick={clearCarryAdjustment}>
                Voltar ao automático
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

      {/* Modal Abater */}
      <Modal
        open={!!discountModal}
        onClose={() => setDiscountModal(null)}
        title={discountModal ? `Abater em ${discountModal.desc}` : "Abater valor"}
      >
        {discountModal && (
          <form onSubmit={submitDiscount}>
            <p className="mb-3 text-[13px] text-slate-300">
              Valor original: <strong className="text-foreground">{money(discountModal.baseAmount)}</strong>.
              Informe o valor abatido/descontado neste mês (0 remove o abatimento).
            </p>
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

      {/* Modal Estorno */}
      <Modal
        open={!!refundModal}
        onClose={() => setRefundModal(null)}
        title={refundModal ? `Estorno — ${refundModal.desc}` : "Estorno"}
      >
        {refundModal && (
          <form onSubmit={submitRefund}>
            <p className="mb-3 text-[13px] text-slate-300">
              Valor base no mês: <strong className="text-foreground">{money(refundModal.baseAmount)}</strong>.
              Informe o valor estornado (0 remove o estorno).
            </p>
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

      {/* Modal Abater na conta corrente */}
      <Modal open={!!moveModal} onClose={() => setMoveModal(null)} title="Abater parcela na conta corrente">
        {moveModal && (
          <div className="space-y-4">
            <p className="text-[13.5px] text-slate-200">
              Lançar <strong>{money(moveModal.partAmount)}</strong> de <strong>{moveModal.purchase.desc}</strong> como
              conta paga hoje e{" "}
              {moveModal.purchase.recurring ? "manter a assinatura mensal" : "reduzir 1 parcela do cartão"}?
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
                Confirmar abatimento
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      {f.modal}
    </>
  );
}