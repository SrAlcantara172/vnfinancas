import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  CreditCard,
  PiggyBank,
  Receipt,
  SlidersHorizontal,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Kpi, Modal, Progress } from "@/components/vn/ui";
import {
  CategoryBreakdownCard,
  categoryColor,
  type CategoryBreakdownItem,
} from "@/components/vn/dashboard-charts";
import {
  computeMonthCarryover,
  loadCarryoverSettings,
  saveCarryoverSettings,
  type CarryoverSettings,
} from "@/lib/carryover";
import {
  addMonths,
  billEffectiveAmount,
  billInstallmentNum,
  brl,
  cardInvoiceLineItems,
  cardPaidAmountInMonth,
  invoice,
  isBillPaid,
  isTransferDone,
  monthLabel,
  summary,
  toBrl,
  transferEffectiveAmount,
  transferInstallmentNum,
  useVn,
  type Bill,
  type Data,
} from "@/lib/vn-store";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Visão geral — VnFinanças" }] }),
  component: () => <Shell title="Visão geral"><Page /></Shell>,
});

type MonthFlowRow = {
  month: string;
  realizedIncome: number;
  realizedExpenses: number;
  projectedIncome: number;
  projectedExpenses: number;
};

function todayIsoInSP(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getBillsBarTone(bills: Bill[], month: string): {
  tone: "ok" | "warning" | "bad";
  label: string;
} {
  const active = bills.filter((b) => billInstallmentNum(b, month) > 0);
  const pending = active.filter((b) => !isBillPaid(b, month));
  if (pending.length === 0) {
    return { tone: "ok", label: "Tudo pago" };
  }

  const today = todayIsoInSP();
  const hasOverdue = pending.some((b) => b.due && b.due < today);
  if (hasOverdue) {
    return { tone: "bad", label: "Há conta vencida" };
  }

  const hasDueSoon = pending.some((b) => {
    if (!b.due || !b.due.startsWith(month)) return false;
    const dueDay = Number(b.due.slice(8, 10));
    const todayDay = today.startsWith(month) ? Number(today.slice(8, 10)) : 1;
    return dueDay - todayDay <= 3;
  });

  if (hasDueSoon) {
    return { tone: "warning", label: "Vencimento próximo" };
  }

  return { tone: "ok", label: "Em dia" };
}

function buildMonthFlow(data: Data, m: string): MonthFlowRow {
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
  const paidCards = creditCards.reduce(
    (acc, c) => acc + cardPaidAmountInMonth(data, c, m),
    0,
  );

  return {
    month: m,
    realizedIncome: s.income,
    realizedExpenses: Math.round((paidBills + paidCards + doneTransfers) * 100) / 100,
    projectedIncome: s.income,
    projectedExpenses: Math.round((s.billsTotal + s.cards + s.transfersTotal) * 100) / 100,
  };
}

function sumCategoriesForMonth(data: Data, m: string): Map<string, number> {
  const totals = new Map<string, number>();
  const add = (cat: string, val: number) => {
    if (val <= 0) return;
    const key = cat.trim() || "Outros";
    totals.set(key, (totals.get(key) ?? 0) + val);
  };

  for (const b of data.bills) {
    if (billInstallmentNum(b, m) <= 0) continue;
    add(b.category, billEffectiveAmount(b, m));
  }

  for (const c of data.cards) {
    if (c.kind === "meal") continue;
    for (const line of cardInvoiceLineItems(data, c.id, m)) {
      add(line.purchase.category, line.amount);
    }
  }

  for (const t of data.transfers) {
    if (transferInstallmentNum(t, m) <= 0) continue;
    add(t.category || "Transferências", transferEffectiveAmount(t, m));
  }

  return totals;
}

function buildCategoryBreakdown(data: Data, m: string): CategoryBreakdownItem[] {
  const curMap = sumCategoriesForMonth(data, m);
  const prevMap = sumCategoriesForMonth(data, addMonths(m, -1));
  const keys = Array.from(new Set([...curMap.keys(), ...prevMap.keys()]));

  return keys
    .map((category, index) => {
      const total = Math.round((curMap.get(category) ?? 0) * 100) / 100;
      const prevTotal = Math.round((prevMap.get(category) ?? 0) * 100) / 100;
      return {
        category,
        total,
        prevTotal,
        prevIsPartial: false,
        color: categoryColor(category, index),
      };
    })
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);
}

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const sym = currency === "EUR" ? "€" : "R$";
  const fromBrl = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));

  const [flowMode, setFlowMode] = useState<"realized" | "projected">("realized");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [carryoverSettings, setCarryoverSettings] = useState<CarryoverSettings>(() =>
    loadCarryoverSettings(),
  );
  const [openingModalOpen, setOpeningModalOpen] = useState(false);

  useEffect(() => {
    saveCarryoverSettings(carryoverSettings);
  }, [carryoverSettings]);

  const s = summary(data, month);
  const carryover = useMemo(
    () => computeMonthCarryover(data, month, carryoverSettings),
    [data, month, carryoverSettings],
  );

  const ratio = s.income > 0 ? Math.round(((s.expenses + s.transfersTotal) / s.income) * 100) : 0;
  const isJanuary = month.endsWith("-01");
  const cameFromLabel = isJanuary
    ? "Veio de dezembro"
    : `Veio de ${carryover.prevMonthLabel}`;

  const billsTone = getBillsBarTone(data.bills, month);
  const billsPct = s.billsTotal > 0 ? Math.round((s.billsPaid / s.billsTotal) * 100) : 100;

  const flows = [-2, -1, 0, 1, 2, 3].map((offset) => buildMonthFlow(data, addMonths(month, offset)));
  const maxFlow = Math.max(
    1,
    ...flows.flatMap((row) => [
      flowMode === "realized" ? row.realizedIncome : row.projectedIncome,
      flowMode === "realized" ? row.realizedExpenses : row.projectedExpenses,
    ]),
  );

  const categoryItems = buildCategoryBreakdown(data, month);
  const reconciledCategoryTotal = categoryItems.reduce((acc, item) => acc + item.total, 0);

  const pendingBills = data.bills.filter((b) => billInstallmentNum(b, month) > 0 && !isBillPaid(b, month));
  const pendingTransfers = data.transfers.filter((t) => transferInstallmentNum(t, month) > 0 && !isTransferDone(t, month));

  const freeIsAlert = carryover.freeTotal < 0;
  const expectedAfterCarryover = Math.round((carryover.carriedFromPrev + s.expectedInAccount) * 100) / 100;

  function saveOpeningForm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const baseMonth = String(fd.get("baseMonth") || carryoverSettings.baseMonth).trim();
    const rawAdj = Number(String(fd.get("manualAdjustment") || "0").replace(",", "."));
    const adjBrl = Number.isFinite(rawAdj) ? toBrl(rawAdj) : 0;

    setCarryoverSettings((prev) => ({
      baseMonth: /^\d{4}-\d{2}$/.test(baseMonth) ? baseMonth : prev.baseMonth,
      manualOpeningByMonth: {
        ...prev.manualOpeningByMonth,
        [month]: adjBrl,
      },
    }));
    setOpeningModalOpen(false);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">Visão geral</h1>
          <p className="text-[13.5px] text-slate-300">Resumo de {monthLabel(month)}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <MonthBar />
          <button
            type="button"
            onClick={() => setOpeningModalOpen(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-[13px] font-medium text-slate-200 hover:bg-accent"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Saldo inicial
          </button>
          <button
            type="button"
            onClick={() => f.open("income")}
            className="min-h-11 rounded-lg bg-primary px-4 py-2 text-[13.5px] font-medium text-primary-foreground hover:bg-primary/90"
          >
            + Receita
          </button>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Receitas"
          value={brl(s.income, hide)}
          icon={<TrendingUp className="h-4 w-4" />}
          hint="Entradas do mês"
          glow="green"
        />
        <Kpi
          label="Despesas + transf."
          value={brl(s.expenses + s.transfersTotal, hide)}
          icon={<Receipt className="h-4 w-4" />}
          hint={`${ratio}% da renda`}
          glow={ratio > 100 ? "amber" : "green"}
        />
        <Kpi
          label="Pago / enviado"
          value={brl(s.paidOutTotal, hide)}
          icon={<CheckCircle2 className="h-4 w-4" />}
          hint={`Pendente: ${brl(s.pendingTotal + s.transfersPending, hide)}`}
          glow="green"
        />
        <Kpi
          label="Saldo livre"
          value={brl(carryover.freeTotal, hide)}
          tone={freeIsAlert ? "warning" : "neutral"}
          glow={freeIsAlert ? "amber" : "green"}
          icon={<Wallet className="h-4 w-4" />}
          hint={
            carryover.hasPrevBalance
              ? `${brl(carryover.carriedFromPrev, hide)} que veio do mês passado + ${brl(carryover.currentMonthResult, hide)} deste mês`
              : "Só deste mês, sem saldo anterior"
          }
          footer={
            <div className="space-y-0.5 text-[11.5px]">
              {carryover.hasPrevBalance && (
                <p className="text-emerald-300/90">
                  {cameFromLabel}: {brl(carryover.carriedFromPrev, hide)}
                </p>
              )}
              <p className="text-slate-400">
                Previsto em conta: {brl(expectedAfterCarryover, hide)}
              </p>
            </div>
          }
        />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <CardBox
            title="Fluxo mensal"
            sub={flowMode === "realized" ? "Entradas vs. pago/enviado" : "Entradas vs. previsto"}
            glow="green"
            action={
              <div className="inline-flex rounded-xl border border-border bg-muted/60 p-0.5">
                <button
                  type="button"
                  onClick={() => setFlowMode("realized")}
                  className={`min-h-10 rounded-[10px] px-3 text-xs font-medium ${
                    flowMode === "realized" ? "bg-primary text-primary-foreground" : "text-slate-300"
                  }`}
                >
                  Realizado
                </button>
                <button
                  type="button"
                  onClick={() => setFlowMode("projected")}
                  className={`min-h-10 rounded-[10px] px-3 text-xs font-medium ${
                    flowMode === "projected" ? "bg-primary text-primary-foreground" : "text-slate-300"
                  }`}
                >
                  Previsto
                </button>
              </div>
            }
          >
            <div className="space-y-3">
              {flows.map((row) => {
                const inc = flowMode === "realized" ? row.realizedIncome : row.projectedIncome;
                const exp = flowMode === "realized" ? row.realizedExpenses : row.projectedExpenses;
                const incPct = Math.min(100, Math.round((inc / maxFlow) * 100));
                const expPct = Math.min(100, Math.round((exp / maxFlow) * 100));
                const isCurrent = row.month === month;
                return (
                  <div
                    key={row.month}
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      isCurrent ? "border-primary/50 bg-primary/10" : "border-border/60 bg-muted/30"
                    }`}
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{monthLabel(row.month)}</span>
                      <span className="tabular-nums text-slate-300">
                        Entradas {brl(inc, hide)} · Saídas {brl(exp, hide)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-emerald-400" style={{ width: `${incPct}%` }} />
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${expPct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardBox>
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_190px_115px_at_100%_0%,rgba(16,185,129,0.14),transparent_72%)]">
          <CategoryBreakdownCard
            items={categoryItems}
            reconciledTotal={reconciledCategoryTotal}
            scopeLabel="contas, cartões e transferências"
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            hide={hide}
            currency={currency}
            rate={rate}
          />
        </div>
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <CardBox
          title="Contas a pagar"
          sub={`${pendingBills.length} pendente(s) · ${billsTone.label}`}
          icon={<Clock className="h-4 w-4" />}
          glow={billsTone.tone === "bad" ? "amber" : "green"}
          action={<Link to="/contas" className="text-xs font-medium text-primary hover:underline">Ver contas</Link>}
        >
          <Progress pct={billsPct} tone={billsTone.tone} />
          <p className="mt-2 text-xs text-slate-300">
            Pago: <strong className="text-success">{brl(s.billsPaid, hide)}</strong> · Total:{" "}
            <strong className="text-foreground">{brl(s.billsTotal, hide)}</strong>
          </p>
        </CardBox>

        <CardBox
          title="Cartões de crédito"
          sub={`Fatura total de ${monthLabel(month)}`}
          icon={<CreditCard className="h-4 w-4" />}
          glow={s.cardsPending > 0 ? "amber" : "green"}
          action={<Link to="/cartoes" className="text-xs font-medium text-primary hover:underline">Ver cartões</Link>}
        >
          <p className="text-lg font-semibold tabular-nums text-warning">{brl(invoice(data, null, month), hide)}</p>
          <p className="mt-1 text-xs text-slate-300">
            Pago: <strong className="text-success">{brl(s.cardsPaid, hide)}</strong> · Pendente:{" "}
            <strong className="text-foreground">{brl(s.cardsPending, hide)}</strong>
          </p>
        </CardBox>

        <CardBox
          title="Transferências e caixinhas"
          sub={`${pendingTransfers.length} pendente(s)`}
          icon={<ArrowLeftRight className="h-4 w-4" />}
          glow="green"
          action={<Link to="/transferencias" className="text-xs font-medium text-primary hover:underline">Ver transf.</Link>}
        >
          <p className="text-lg font-semibold tabular-nums text-foreground">{brl(s.transfersTotal, hide)}</p>
          <p className="mt-1 text-xs text-slate-300">
            <PiggyBank className="mr-1 inline h-3.5 w-3.5 text-primary" />
            Guardado: <strong className="text-success">{brl(s.piggyTotal, hide)}</strong>
          </p>
        </CardBox>
      </div>

      {data.incomes.length === 0 && data.bills.length === 0 && data.cards.length === 0 && (
        <CardBox title="Comece por aqui">
          <Empty>Cadastre receitas, contas ou cartões para acompanhar seu fluxo mensal.</Empty>
        </CardBox>
      )}

      <Modal
        open={openingModalOpen}
        onClose={() => setOpeningModalOpen(false)}
        title="Saldo inicial e data-base"
      >
        <form onSubmit={saveOpeningForm} className="space-y-3">
          <Field label="Mês base do encadeamento (YYYY-MM)">
            <input
              name="baseMonth"
              type="month"
              defaultValue={carryoverSettings.baseMonth}
              className="vn-input"
              required
            />
          </Field>
          <Field label={`Ajuste manual de entrada para ${monthLabel(month)} (${sym})`}>
            <input
              name="manualAdjustment"
              type="number"
              step="0.01"
              defaultValue={fromBrl(carryoverSettings.manualOpeningByMonth[month] ?? 0)}
              className="vn-input"
            />
          </Field>
          <p className="text-xs text-slate-400">
            Exemplo: se dezembro de 2026 fechou com R$ 706,93 e a base é 2026-12, janeiro de 2027 exibe automaticamente{" "}
            <strong className="text-slate-200">Veio de dezembro: R$ 706,93</strong> somado ao resultado de janeiro.
          </p>
          <div className="flex gap-2 pt-2">
            <Btn type="button" variant="ghost" onClick={() => setOpeningModalOpen(false)} className="flex-1">
              Cancelar
            </Btn>
            <Btn type="submit" className="flex-1">
              Salvar
            </Btn>
          </div>
        </form>
      </Modal>

      {f.modal}
    </>
  );
}
