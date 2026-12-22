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
import { useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, CardLimitBar, Empty, Kpi, Modal, Progress } from "@/components/vn/ui";
import { purchaseBaseInvoiceMonth } from "@/lib/card-cycle";
import {
  actions,
  billDiscountInMonth,
  billEffectiveAmount,
  billEndMonth,
  billInstallmentNum,
  billRemainingAmount,
  brl,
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

function Dashboard() {
  const { data, month, hide, currency, rate, rateLive } = useVn();
  const f = useForm();
  const s = summary(data, month);
  const sym = currency === "EUR" ? "€" : "R$";
  const fromBrl = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));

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

  const incomes = data.incomes.filter((i) => incomeInMonth(i, month));
  const bills = data.bills.filter((b) => billInstallmentNum(b, month) > 0);
  const transfers = data.transfers.filter((t) => transferInstallmentNum(t, month) > 0);
  const creditCards = data.cards.filter((c) => c.kind !== "meal");
  const mealCards = data.cards.filter((c) => c.kind === "meal");
  const totalLimit = creditCards.reduce((acc, c) => acc + c.limit, 0);
  const totalUsed = creditCards.reduce((acc, c) => acc + usedLimit(data, c.id, month), 0);
  const limitPct = totalLimit > 0 ? Math.round((totalUsed / totalLimit) * 100) : 0;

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

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Visão geral</h1>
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

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Rendas do mês"
          value={brl(s.income, hide)}
          hint={`${incomes.length} ${incomes.length === 1 ? "fonte ativa" : "fontes ativas"}`}
          icon={<Wallet className="h-4 w-4" />}
        />
        <Kpi
          label="Despesas do mês"
          value={brl(s.expenses, hide)}
          hint={`Contas ${brl(s.billsTotal, hide)} · Faturas ${brl(s.cards, hide)}`}
          tone="warning"
          icon={<Receipt className="h-4 w-4" />}
        />
        <Kpi
          label="Deveria ter em conta agora"
          value={brl(s.expectedInAccount, hide)}
          hint={`Pago no mês: ${brl(s.paidOutTotal, hide)} · Falta: ${brl(s.pendingTotal, hide)}`}
          tone={s.expectedInAccount >= 0 ? "ok" : "bad"}
          icon={<Landmark className="h-4 w-4" />}
        />
        <Kpi
          label="Saldo livre projetado"
          value={brl(s.free, hide)}
          hint={s.free >= 0 ? "Após contas, faturas e transferências" : "Orçamento estourado no mês"}
          tone={s.free >= 0 ? "ok" : "bad"}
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
                className="inline-flex min-h-9 items-center gap-1 text-[13px] text-primary hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar
              </button>
            }
          >
            {incomes.length === 0 ? (
              <Empty>Nenhuma renda lançada neste mês.</Empty>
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
                    <span className="tabular-nums font-semibold text-success">+{brl(i.amount, hide)}</span>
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
              <Link to="/contas" className="text-[13px] text-primary hover:underline">
                Ver todas
              </Link>
            }
          >
            {bills.length === 0 ? (
              <Empty>Nenhuma conta neste mês.</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {bills.map((b) => {
                  const paid = isBillPaid(b, month);
                  const discount = billDiscountInMonth(b, month);
                  const effective = billEffectiveAmount(b, month);
                  const remaining = billRemainingAmount(b, month);
                  const num = billInstallmentNum(b, month);
                  const endM = billEndMonth(b);
                  const recurring = isRecurringBill(b);
                  return (
                    <li
                      key={b.id}
                      className={`flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm ${paid ? "opacity-65" : ""}`}
                    >
                      <div className="min-w-0">
                        <p className={`truncate font-medium ${paid ? "line-through" : ""}`}>{b.desc}</p>
                        <p className="text-[12px] text-slate-400">
                          {b.category} · vence dia {b.due.slice(8, 10) || "—"}
                          {recurring
                            ? ` · Mensal (${num}ª)`
                            : b.installments && b.installments > 1
                              ? ` · Parcela ${num}/${b.installments} (até ${endM ? shortMonthLabel(endM) : "—"})`
                              : ""}
                          {discount > 0 && ` · Abatimento ${brl(discount, hide)}`}
                          {!recurring && b.installments && b.installments > 1 && ` · Falta ${brl(remaining, hide)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          {discount > 0 && (
                            <span className="block text-[11px] text-slate-400 line-through">
                              {brl(b.amount, hide)}
                            </span>
                          )}
                          <span className="tabular-nums font-medium">{brl(effective, hide)}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openBillDiscount(b)}
                          className="min-h-9 rounded-lg border border-border px-2.5 py-1 text-[12px] text-slate-200 hover:bg-accent"
                        >
                          {discount > 0 ? "Abatido" : "Abater"}
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.toggleBillPaid(b.id, month)}
                          aria-label={paid ? `Desmarcar ${b.desc}` : `Marcar ${b.desc} como paga`}
                          className={`grid h-9 w-9 place-items-center rounded-lg border ${
                            paid ? "border-success/40 bg-success/15 text-success" : "border-border text-slate-300 hover:bg-accent"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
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
                : `${s.transfersDone} de ${s.transfersCount} enviadas · Falta ${brl(s.transfersPending, hide)}`
            }
            icon={<ArrowLeftRight className="h-4 w-4" />}
            action={
              <button
                type="button"
                onClick={() => f.open("transfer")}
                className="inline-flex min-h-9 items-center gap-1 text-[13px] text-primary hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Registrar
              </button>
            }
          >
            {transfers.length === 0 ? (
              <Empty>Sem transferências neste mês.</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {transfers.map((t) => {
                  const done = isTransferDone(t, month);
                  const discount = transferDiscountInMonth(t, month);
                  const effective = transferEffectiveAmount(t, month);
                  const remaining = transferRemainingAmount(t, month);
                  const num = transferInstallmentNum(t, month);
                  const endM = transferEndMonth(t);
                  const recurring = isRecurringTransfer(t);
                  return (
                    <li
                      key={t.id}
                      className={`flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm ${done ? "opacity-65" : ""}`}
                    >
                      <div className="min-w-0">
                        <p className={`truncate font-medium ${done ? "line-through" : ""}`}>{t.person}</p>
                        <p className="text-[12px] text-slate-400">
                          {t.desc || "Transferência"} · {t.category || "Outros"} · dia {t.date.slice(8, 10) || "—"}
                          {recurring
                            ? ` · Mensal (${num}ª)`
                            : t.installments && t.installments > 1
                              ? ` · Parcela ${num}/${t.installments} (até ${endM ? shortMonthLabel(endM) : "—"})`
                              : ""}
                          {discount > 0 && ` · Abatimento ${brl(discount, hide)}`}
                          {!recurring && t.installments && t.installments > 1 && ` · Falta ${brl(remaining, hide)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          {discount > 0 && (
                            <span className="block text-[11px] text-slate-400 line-through">
                              {brl(t.amount, hide)}
                            </span>
                          )}
                          <span className="tabular-nums font-medium">{brl(effective, hide)}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openTransferDiscount(t)}
                          className="min-h-9 rounded-lg border border-border px-2.5 py-1 text-[12px] text-slate-200 hover:bg-accent"
                        >
                          {discount > 0 ? "Abatido" : "Abater"}
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.toggleTransferDone(t.id, month)}
                          aria-label={done ? `Desmarcar transferência para ${t.person}` : `Marcar transferência para ${t.person} como enviada`}
                          className={`grid h-9 w-9 place-items-center rounded-lg border ${
                            done ? "border-success/40 bg-success/15 text-success" : "border-border text-slate-300 hover:bg-accent"
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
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
                ? `Crédito usado: ${brl(totalUsed, hide)} de ${brl(totalLimit, hide)}`
                : "Crédito e benefícios separados"
            }
            icon={<CreditCard className="h-4 w-4" />}
            action={
              <Link to="/cartoes" className="text-[13px] text-primary hover:underline">
                Gerenciar
              </Link>
            }
          >
            {creditCards.length === 0 && mealCards.length === 0 ? (
              <Empty>Nenhum cartão cadastrado.</Empty>
            ) : (
              <div className="space-y-4">
                {creditCards.length > 0 && (
                  <>
                    <CardLimitBar
                      usedLabel={brl(totalUsed, hide)}
                      limitLabel={brl(totalLimit, hide)}
                      pct={limitPct}
                    />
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
                              <span className="truncate">{c.name}</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openInvoiceRefund(c)}
                                  className="min-h-8 rounded-md border border-border px-2 py-0.5 text-[11px] text-slate-200 hover:bg-accent"
                                >
                                  {invRefund > 0 ? `Estorno ${brl(invRefund, hide)}` : "Estorno fatura"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => actions.toggleInvoicePaid(c.id, month)}
                                  className={`min-h-8 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                    paid ? "bg-success/15 text-success" : "bg-muted text-slate-300 hover:bg-accent"
                                  }`}
                                >
                                  {paid ? "Paga" : "Marcar paga"}
                                </button>
                                <span className={`tabular-nums shrink-0 ${paid ? "text-success" : "text-warning"}`}>
                                  {brl(inv, hide)}
                                </span>
                              </div>
                            </div>
                            <p className="mt-0.5 text-[12px] text-slate-400">
                              Fechamento dia {c.closingDay ?? 28} · Vence dia {c.dueDay}
                              {!paid && pending > 0 && ` · Falta ${brl(pending, hide)}`}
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
                                        className="flex min-w-0 items-center gap-2 text-left hover:text-foreground"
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
                                        <span className={`truncate ${checked ? "text-slate-400 line-through" : "text-slate-200"}`}>
                                          {p.desc}
                                          {p.recurring
                                            ? " (mensal)"
                                            : p.installments > 1
                                              ? ` (${instNum}/${p.installments})`
                                              : ""}
                                          {pRefund > 0 ? ` · estorno ${brl(pRefund, hide)}` : ""}
                                        </span>
                                      </button>
                                      <div className="flex shrink-0 items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => openPurchaseRefund(p)}
                                          className="rounded border border-border px-1.5 py-0.5 text-[10.5px] text-slate-300 hover:bg-accent"
                                        >
                                          {pRefund > 0 ? "Estornado" : "Estornar"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setMoveModal({ purchase: p, partAmount })}
                                          className="rounded border border-border px-1.5 py-0.5 text-[10.5px] text-primary hover:bg-accent"
                                        >
                                          Abater conta
                                        </button>
                                        <span className="tabular-nums text-slate-200">
                                          {brl(partAmount, hide)}
                                        </span>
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
                            Benefício: saldo <strong className="tabular-nums text-success">{brl(available, hide)}</strong>, gasto no mês{" "}
                            <strong className="tabular-nums text-warning">{brl(spent, hide)}</strong>
                          </p>
                          <div className="mt-2">
                            <CardLimitBar usedLabel={brl(spent, hide)} limitLabel={brl(budget, hide)} pct={pctMeal} />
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
              <Empty>Sem gastos registrados neste mês.</Empty>
            ) : (
              <div className="space-y-3">
                {byCat.map((x) => (
                  <div key={x.cat}>
                    <div className="mb-1 flex justify-between text-[13px]">
                      <span className="text-slate-200">{x.cat}</span>
                      <span className="tabular-nums text-slate-300">{brl(x.total, hide)}</span>
                    </div>
                    <Progress pct={(x.total / maxCat) * 100} />
                  </div>
                ))}
              </div>
            )}
          </CardBox>
        </div>
      </section>

      <Modal
        open={!!discountModal}
        onClose={() => setDiscountModal(null)}
        title={discountModal ? `Abater em ${discountModal.desc}` : "Abater valor"}
      >
        {discountModal && (
          <form onSubmit={submitDiscount}>
            <p className="mb-3 text-[13px] text-slate-300">
              Valor original: <strong className="text-foreground">{brl(discountModal.baseAmount, hide)}</strong>.
              Informe o valor abatido/descontado neste mês (0 remove o abatimento).
            </p>
            <label className="mb-4 block">
              <span className="mb-1 block text-[12px] text-slate-300">Valor abatido ({sym})</span>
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
            </label>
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

      <Modal
        open={!!refundModal}
        onClose={() => setRefundModal(null)}
        title={refundModal ? `Estorno — ${refundModal.desc}` : "Estorno"}
      >
        {refundModal && (
          <form onSubmit={submitRefund}>
            <p className="mb-3 text-[13px] text-slate-300">
              Valor base no mês: <strong className="text-foreground">{brl(refundModal.baseAmount, hide)}</strong>.
              Informe o valor estornado (0 remove o estorno).
            </p>
            <label className="mb-4 block">
              <span className="mb-1 block text-[12px] text-slate-300">Valor estornado ({sym})</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={refundInput}
                onChange={(e) => setRefundInput(e.target.value)}
                className="vn-input tabular-nums"
                required
              />
            </label>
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

      <Modal
        open={!!moveModal}
        onClose={() => setMoveModal(null)}
        title="Abater parcela na conta corrente"
      >
        {moveModal && (
          <div className="space-y-4">
            <p className="text-[13.5px] text-slate-200">
              Lançar <strong>{brl(moveModal.partAmount, hide)}</strong> de <strong>{moveModal.purchase.desc}</strong> como
              conta paga hoje e {moveModal.purchase.recurring ? "manter a assinatura mensal" : "reduzir 1 parcela do cartão"}?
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