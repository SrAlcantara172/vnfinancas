import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronRight,
  CreditCard,
  Gift,
  Pencil,
  Percent,
  PiggyBank,
  Receipt,
  Repeat,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Shell, MonthBar, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  addMonths,
  billDiscountInMonth,
  billEffectiveAmount,
  billInstallmentNum,
  brl,
  CATEGORIES,
  installmentIn,
  invoice,
  isBillPaid,
  isInvoicePaid,
  isMealCard,
  isRecurringTransfer,
  isTransferDone,
  mealAvailableInMonth,
  monthLabel,
  shortMonthLabel,
  summary,
  toBrl,
  transferDiscountInMonth,
  transferEffectiveAmount,
  transferEndMonth,
  transferInstallmentNum,
  transferRemainingAmount,
  useVn,
  type Transfer,
} from "@/lib/vn-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Visão geral — VnFinanças" },
      { name: "description", content: "Resumo financeiro mensal, saldo em conta, contas, cartões e cofrinho." },
      { property: "og:title", content: "Visão geral — VnFinanças" },
      { property: "og:description", content: "Resumo financeiro mensal, saldo em conta, contas, cartões e cofrinho." },
    ],
  }),
  component: () => <Shell title="Visão geral"><Page /></Shell>,
});

const PIE_COLORS = [
  "#3B82F6",
  "#22C55E",
  "#F59E0B",
  "#A855F7",
  "#EC4899",
  "#06B6D4",
  "#EF4444",
  "#84CC16",
  "#94A3B8",
];

const TOOLTIP_STYLE = {
  backgroundColor: "#090d16",
  borderColor: "#1e293b",
  borderWidth: 1,
  borderStyle: "solid" as const,
  borderRadius: "10px",
  color: "#f8fafc",
  fontSize: "12px",
  boxShadow: "0 10px 25px rgba(0, 0, 0, 0.45)",
};

function Page() {
  const { user, data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const s = summary(data, month);
  const [editingTransfer, setEditingTransfer] = useState<Transfer | null>(null);
  const [discountTransfer, setDiscountTransfer] = useState<Transfer | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const convertDisplay = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));

  const firstName = (user?.name || user?.email?.split("@")[0] || "Vinicius").split(" ")[0]!;
  const totalOutMonth = Math.round((s.expenses + s.transfersTotal) * 100) / 100;
  const committedPct = s.income > 0 ? Math.max(0, Math.round((totalOutMonth / s.income) * 100)) : 0;
  const paidPct = s.income > 0 ? Math.max(0, Math.min(100, Math.round((s.paidOutTotal / s.income) * 100))) : 0;
  const activeWishes = data.wishes.filter((w) => !w.completed);
  const creditCards = data.cards.filter((c) => c.kind !== "meal");
  const mealCards = data.cards.filter((c) => c.kind === "meal");
  const activeTransfers = data.transfers.filter((t) => transferInstallmentNum(t, month) > 0);

  const monthBills = data.bills
    .filter((b) => billInstallmentNum(b, month) > 0)
    .sort((a, b) => a.due.slice(8, 10).localeCompare(b.due.slice(8, 10)) || a.desc.localeCompare(b.desc));
  const upcomingBills = monthBills.filter((b) => !isBillPaid(b, month)).slice(0, 5);

  // Soma de gastos por categoria no mês selecionado
  const categoryTotalsBrl = new Map<string, number>();
  for (const b of monthBills) {
    const cat = b.category || "Outros";
    const val = billEffectiveAmount(b, month);
    if (val > 0) categoryTotalsBrl.set(cat, (categoryTotalsBrl.get(cat) ?? 0) + val);
  }
  for (const p of data.purchases) {
    if (isMealCard(data, p.cardId)) continue;
    const val = installmentIn(p, month);
    if (val > 0) {
      const cat = p.category || "Outros";
      categoryTotalsBrl.set(cat, (categoryTotalsBrl.get(cat) ?? 0) + val);
    }
  }
  for (const t of activeTransfers) {
    const val = transferEffectiveAmount(t, month);
    if (val > 0) {
      const cat = t.category || "Transferências";
      categoryTotalsBrl.set(cat, (categoryTotalsBrl.get(cat) ?? 0) + val);
    }
  }

  const categoryChartData = Array.from(categoryTotalsBrl.entries())
    .map(([name, amountBrl]) => ({
      name,
      amountBrl,
      value: convertDisplay(amountBrl),
    }))
    .sort((a, b) => b.amountBrl - a.amountBrl);

  // Evolução de 6 meses (recebido vs. gastos totais)
  const timelineMonths = [-3, -2, -1, 0, 1, 2].map((offset) => addMonths(month, offset));
  const monthlyHistoryData = timelineMonths.map((ymKey) => {
    const sumM = summary(data, ymKey);
    const spentM = Math.round((sumM.expenses + sumM.transfersTotal) * 100) / 100;
    return {
      monthKey: ymKey,
      label: shortMonthLabel(ymKey).replace("./", "/"),
      incomeBrl: sumM.income,
      spentBrl: spentM,
      income: convertDisplay(sumM.income),
      spent: convertDisplay(spentM),
    };
  });

  const now = new Date();
  const weekday = now.toLocaleDateString("pt-BR", { weekday: "long" });
  const dayNum = now.getDate();
  const monthCap = now.toLocaleDateString("pt-BR", { month: "long" });
  const dateLine = `${weekday.charAt(0).toUpperCase() + weekday.slice(1)}, ${dayNum} de ${monthCap.charAt(0).toUpperCase() + monthCap.slice(1)}`;

  const barColor = committedPct >= 90 ? "#EF4444" : committedPct >= 70 ? "#F59E0B" : "#22C55E";
  const projGlow = committedPct >= 90 ? "vn-card-glow-danger" : "vn-card-glow";

  function saveTransferEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingTransfer) return;
    const fd = new FormData(e.currentTarget);
    const person = String(fd.get("person") || "").trim();
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const category = String(fd.get("category") || editingTransfer.category || "Outros");
    const date = String(fd.get("date") || editingTransfer.date || `${month}-10`).trim() || `${month}-10`;
    const recurring = Boolean(fd.get("recurring"));
    const installments = recurring
      ? 1
      : Math.min(120, Math.max(1, Number(fd.get("installments")) || editingTransfer.installments || 1));

    if (!person || !Number.isFinite(rawAmount) || rawAmount <= 0) return;

    actions.update("transfers", editingTransfer.id, {
      person,
      desc: desc || person,
      amount: toBrl(rawAmount),
      category,
      date,
      recurring,
      installments,
    });
    setEditingTransfer(null);
  }

  function saveTransferDiscount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!discountTransfer) return;
    const fd = new FormData(e.currentTarget);
    const rawDiscount = Number(fd.get("discount"));
    const discountBrl = Number.isFinite(rawDiscount) && rawDiscount > 0 ? toBrl(rawDiscount) : 0;
    actions.setTransferDiscount(discountTransfer.id, month, discountBrl);
    setDiscountTransfer(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-muted-foreground">{dateLine}</p>
          <h1 className="mt-0.5 text-2xl font-semibold">Boa noite, {firstName}.</h1>
          <p className="text-sm text-muted-foreground">Seu resumo financeiro do mês.</p>
        </div>
        <MonthBar />
      </div>

      {/* Dois cards principais separados: Projeção do mês vs. Saldo esperado em conta agora */}
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <div className={`vn-card ${projGlow} rounded-2xl p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-success" />
              Saldo livre projetado
            </span>
            <span className="tabular-nums font-semibold" style={{ color: barColor }}>
              {committedPct}% comprometido
            </span>
          </div>

          <p className={`tabular-nums mt-2 text-3xl font-bold ${s.free < 0 ? "text-destructive" : "text-success"}`}>
            {brl(s.free, hide)}
          </p>

          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            Renda ({brl(s.income, hide)}) − Despesas ({brl(s.expenses, hide)}) − Transferências ({brl(s.transfersTotal, hide)})
          </p>

          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, committedPct)}%`,
                background: barColor,
              }}
            />
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            {committedPct >= 90
              ? `${committedPct}% da renda já comprometida no mês — margem curta para o restante do mês.`
              : `${committedPct}% da renda comprometida no fechamento do mês.`}
          </p>
        </div>

        <div className="vn-card vn-card-glow-blue rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5 text-primary" />
              Deveria ter em conta agora
            </span>
            <span className="tabular-nums text-primary">{paidPct}% já pago</span>
          </div>

          <p className={`tabular-nums mt-2 text-3xl font-bold ${s.expectedInAccount < 0 ? "text-destructive" : "text-foreground"}`}>
            {brl(s.expectedInAccount, hide)}
          </p>

          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            Renda ({brl(s.income, hide)}) − Já pago ({brl(s.paidOutTotal, hide)})
          </p>

          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${paidPct}%` }}
            />
          </div>

          <p className="tabular-nums mt-3 text-xs text-muted-foreground">
            Ainda falta pagar no mês: <strong className="text-warning">{brl(s.pendingTotal, hide)}</strong>
          </p>
        </div>
      </div>

      {/* Cards de resumo */}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vn-card vn-card-glow rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-success" />
              <span>Salário / Renda do mês</span>
            </span>
            <Link to="/rendas" className="inline-flex shrink-0 items-center gap-0.5 text-primary hover:underline">
              Ver rendas <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="tabular-nums mt-2 text-xl font-semibold text-success">{brl(s.income, hide)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Entradas registradas</p>
        </div>

        <div className="vn-card vn-card-glow rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Receipt className="h-3.5 w-3.5 shrink-0 text-warning" />
              <span>Despesas do mês</span>
            </span>
            <Link to="/contas" className="inline-flex shrink-0 items-center gap-0.5 text-primary hover:underline">
              Ver contas <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="tabular-nums mt-2 text-xl font-semibold">{brl(s.expenses, hide)}</p>
          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            Pago: {brl(s.billsPaid + s.cardsPaid, hide)} · Pendente: {brl(s.pendingTotal, hide)}
          </p>
        </div>

        <div className="vn-card vn-card-glow rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <PiggyBank className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>Cofrinho</span>
            </span>
            <Link to="/investimentos" className="inline-flex shrink-0 items-center gap-0.5 text-primary hover:underline">
              Ver cofrinho <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="tabular-nums mt-2 text-xl font-semibold">{brl(s.piggyTotal, hide)}</p>
          <p className="mt-1 text-xs text-muted-foreground">{data.investments.length} aplicação(ões) guardada(s)</p>
        </div>

        <div className="vn-card vn-card-glow rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span>Transferências / Desejos</span>
            </span>
            <Link to="/transferencias" className="inline-flex shrink-0 items-center gap-0.5 text-primary hover:underline">
              Transf. <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="tabular-nums mt-2 text-xl font-semibold">{brl(s.transfersTotal, hide)}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Gift className="h-3 w-3 shrink-0" />
            <span>{s.transfersCount} transf. · {activeWishes.length} desejo(s)</span>
          </p>
        </div>
      </div>

      {/* Previsão de fechamento + Cartões */}
      <div className="grid gap-4 lg:grid-cols-2">
        <CardBox title="Previsão de fechamento do mês" sub={monthLabel(month)} className="vn-card-glow">
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Renda do mês</span>
              <span className="tabular-nums font-medium text-success">{brl(s.income, hide)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">− Contas do mês (pago {brl(s.billsPaid, hide)})</span>
              <span className="tabular-nums">{brl(s.billsTotal, hide)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">− Faturas de cartão (pago {brl(s.cardsPaid, hide)})</span>
              <span className="tabular-nums">{brl(s.cards, hide)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">− Transferências</span>
              <span className="tabular-nums">{brl(s.transfersTotal, hide)}</span>
            </div>
            <div className="border-t border-border pt-2.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-primary">Deveria ter em conta agora</span>
                <span className={`tabular-nums font-semibold ${s.expectedInAccount < 0 ? "text-destructive" : "text-primary"}`}>
                  {brl(s.expectedInAccount, hide)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span className="font-medium">Saldo livre projetado</span>
                <span className={`tabular-nums font-semibold ${s.free < 0 ? "text-destructive" : "text-success"}`}>
                  {brl(s.free, hide)}
                </span>
              </div>
            </div>
          </div>
        </CardBox>

        <CardBox
          title="Cartões"
          sub={`Fatura de ${monthLabel(month)}`}
          className="vn-card-glow"
          action={
            <Link to="/cartoes" className="text-xs text-primary hover:underline">
              Ver cartões
            </Link>
          }
        >
          {creditCards.length === 0 && mealCards.length === 0 ? (
            <Empty>Nenhum cartão cadastrado.</Empty>
          ) : (
            <div className="space-y-3">
              {creditCards.map((c) => {
                const nowInv = invoice(data, c.id, month);
                const nextInv = invoice(data, c.id, addMonths(month, 1));
                const paid = isInvoicePaid(c, month, data);
                return (
                  <div key={c.id} className="rounded-xl border border-border bg-background/40 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium">
                        <CreditCard className="h-4 w-4 shrink-0 text-primary" />
                        <span className="truncate">{c.name}</span>
                        {c.last4 ? <span className="shrink-0 text-xs text-muted-foreground">•••• {c.last4}</span> : null}
                      </span>
                      <button
                        type="button"
                        onClick={() => actions.toggleInvoicePaid(c.id, month)}
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                          paid ? "bg-success/15 text-success" : "bg-muted text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {paid ? "Fatura paga" : "Marcar como paga"}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-muted-foreground">Fatura atual</span>
                        <p className={`tabular-nums font-medium ${paid ? "text-success line-through" : "text-warning"}`}>
                          {brl(nowInv, hide)}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Próxima fatura</span>
                        <p className="tabular-nums font-medium">{brl(nextInv, hide)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}

              {mealCards.map((c) => {
                const { available, spent } = mealAvailableInMonth(data, c, month);
                return (
                  <div key={c.id} className="rounded-xl border border-border bg-background/40 p-3">
                    <div className="mb-1 flex items-center justify-between gap-2 text-sm font-medium">
                      <span className="truncate">{c.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">Vale-refeição</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-muted-foreground">Quanto ainda tem</span>
                        <p className="tabular-nums font-medium text-success">{brl(available, hide)}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Quanto já gastou</span>
                        <p className="tabular-nums font-medium text-warning">{brl(spent, hide)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBox>
      </div>

      {/* Contas pendentes do mês */}
      <div className="mt-4">
        <CardBox
          title="Pendências do mês"
          sub="Contas ainda não marcadas como pagas"
          icon={<CalendarDays className="h-4 w-4" />}
          className="vn-card-glow"
          action={
            <Link to="/contas" className="text-xs text-primary hover:underline">
              Ver todas
            </Link>
          }
        >
          {upcomingBills.length === 0 ? (
            <Empty>Todas as contas do mês estão pagas.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {upcomingBills.map((b) => {
                const val = billEffectiveAmount(b, month);
                const disc = billDiscountInMonth(b, month);
                return (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{b.desc}</p>
                      <p className="text-xs text-muted-foreground">
                        Dia {b.due.slice(8, 10) || "10"} · {b.category}
                        {disc > 0 ? ` · desconto ${brl(disc, hide)}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums font-medium text-warning">{brl(val, hide)}</span>
                      <Btn variant="ghost" onClick={() => actions.toggleBillPaid(b.id, month)}>
                        Pagar
                      </Btn>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBox>
      </div>

      {/* Transferências do mês no mesmo padrão de Contas + Pessoa */}
      <div className="mt-4">
        <CardBox
          title="Transferências do mês"
          sub={
            activeTransfers.length > 0
              ? `Pendente: ${brl(s.transfersPending, hide)} · Enviado: ${brl(s.transfersDone, hide)}`
              : "Repasses mensais e parcelas"
          }
          icon={<ArrowLeftRight className="h-4 w-4" />}
          className="vn-card-glow"
          action={
            <Link to="/transferencias" className="text-xs text-primary hover:underline">
              Ver todas
            </Link>
          }
        >
          {activeTransfers.length === 0 ? (
            <Empty>Nenhuma transferência neste mês.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {activeTransfers.map((t) => {
                const done = isTransferDone(t, month);
                const recurring = isRecurringTransfer(t);
                const instNum = transferInstallmentNum(t, month);
                const count = t.installments && t.installments > 1 ? t.installments : 1;
                const endMonth = transferEndMonth(t);
                const discount = transferDiscountInMonth(t, month);
                const effective = transferEffectiveAmount(t, month);
                const remaining = transferRemainingAmount(t, month);
                const originalTotal = Math.round(t.amount * count * 100) / 100;
                const dayStr = t.date.split("-")[2] ? `dia ${Number(t.date.split("-")[2])}` : t.date;
                const labelTitle = t.desc && t.desc.trim() && t.desc !== t.person ? `${t.desc} · ${t.person}` : t.person;

                return (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`truncate font-medium ${done ? "text-muted-foreground line-through" : ""}`}>
                          {labelTitle}
                        </p>
                        {recurring && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                            <Repeat className="h-3 w-3" />mensal
                          </span>
                        )}
                        {!recurring && count > 1 && (
                          <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                            {instNum}/{count}
                            {endMonth ? ` · acaba em ${shortMonthLabel(endMonth)}` : ""}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Para: <span className="text-foreground/90">{t.person}</span>
                        {" · "}
                        {t.category || "Outros"}
                        {" · "}
                        {dayStr}
                        {!recurring && count > 1 && (
                          <>
                            {" · restante "}
                            <span className="tabular-nums">{brl(remaining, hide)}</span>
                            {" (de "}
                            <span className="tabular-nums">{brl(originalTotal, hide)}</span>
                            {")"}
                          </>
                        )}
                        {discount > 0 && (
                          <span className="ml-1.5 text-success">
                            · desconto {brl(discount, hide)}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="mr-1 text-right">
                        {discount > 0 && (
                          <span className="tabular-nums block text-[11px] text-muted-foreground line-through">
                            {brl(t.amount, hide)}
                          </span>
                        )}
                        <span className="tabular-nums font-medium">{brl(effective, hide)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => actions.toggleTransferDone(t.id, month)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                          done
                            ? "bg-success/15 text-success hover:bg-success/25"
                            : "bg-warning/15 text-warning hover:bg-warning/25"
                        }`}
                      >
                        {done ? (
                          <span className="inline-flex items-center gap-1">
                            <Check className="h-3 w-3" />Enviada
                          </span>
                        ) : (
                          "Pendente"
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label="Desconto na transferência"
                        title="Desconto no mês"
                        onClick={() => setDiscountTransfer(t)}
                        className={`rounded p-1.5 transition-colors hover:bg-accent ${
                          discount > 0 ? "text-success" : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Percent className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        aria-label="Editar transferência"
                        title="Editar transferência"
                        onClick={() => setEditingTransfer(t)}
                        className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        aria-label="Excluir transferência"
                        title="Excluir transferência"
                        onClick={() => actions.remove("transfers", t.id)}
                        className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBox>
      </div>

      {/* Gráficos por último: Gastos por categoria (pizza) + Evolução mensal (recebido vs. gastos) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <CardBox
          title="Gastos por categoria"
          sub={`Distribuição em ${monthLabel(month)}`}
          className="vn-card-glow"
        >
          {categoryChartData.length === 0 ? (
            <Empty>Nenhum gasto categorizado neste mês.</Empty>
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-2">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="rgba(9,13,22,0.7)"
                      strokeWidth={1.5}
                    >
                      {categoryChartData.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]!} />
                      ))}
                    </Pie>
                    <Tooltip
                      wrapperStyle={{ outline: "none", zIndex: 30 }}
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: "#f8fafc" }}
                      labelStyle={{ color: "#cbd5e1", fontWeight: 600 }}
                      formatter={(val: unknown, name: unknown) => [
                        brl(toBrl(Number(val) || 0), hide),
                        String(name ?? ""),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="space-y-2 text-xs">
                {categoryChartData.map((item, idx) => (
                  <li key={item.name} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length]! }}
                      />
                      <span className="truncate text-muted-foreground">{item.name}</span>
                    </span>
                    <span className="tabular-nums shrink-0 font-medium">{brl(item.amountBrl, hide)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardBox>

        <CardBox
          title="Recebido vs. Gastos nos meses"
          sub="Histórico de entradas e saídas"
          className="vn-card-glow"
        >
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyHistoryData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="vnIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22C55E" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22C55E" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="vnSpentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${sym} ${v}`}
                />
                <Tooltip
                  cursor={{ stroke: "rgba(148,163,184,0.25)", strokeWidth: 1 }}
                  wrapperStyle={{ outline: "none", zIndex: 30 }}
                  contentStyle={TOOLTIP_STYLE}
                  itemStyle={{ color: "#f8fafc" }}
                  labelStyle={{ color: "#cbd5e1", fontWeight: 600 }}
                  formatter={(val: unknown, name: unknown) => [
                    brl(toBrl(Number(val) || 0), hide),
                    name === "income" ? "Recebido" : "Gastos",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="income"
                  stroke="#22C55E"
                  strokeWidth={2}
                  fill="url(#vnIncomeGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="spent"
                  name="spent"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  fill="url(#vnSpentGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
              Recebido ({monthLabel(month)}): <strong className="tabular-nums text-success">{brl(s.income, hide)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
              Gastos ({monthLabel(month)}): <strong className="tabular-nums text-warning">{brl(totalOutMonth, hide)}</strong>
            </span>
          </div>
        </CardBox>
      </div>

      {/* Modal: Editar transferência */}
      <Modal open={!!editingTransfer} onClose={() => setEditingTransfer(null)} title="Editar transferência">
        {editingTransfer && (
          <form onSubmit={saveTransferEdit}>
            <Field label="Pessoa">
              <input name="person" defaultValue={editingTransfer.person} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="O que é / Descrição">
                <input name="desc" defaultValue={editingTransfer.desc ?? editingTransfer.person} className="vn-input" />
              </Field>
              <Field label="Categoria">
                <select name="category" defaultValue={editingTransfer.category || "Outros"} className="vn-input">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor da parcela / repasse (${sym})`}>
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  defaultValue={fromBrlInput(editingTransfer.amount)}
                  className="vn-input"
                  required
                />
              </Field>
              <Field label="Parcelas (1 = à vista)">
                <input
                  name="installments"
                  type="number"
                  min={1}
                  max={120}
                  defaultValue={editingTransfer.installments || 1}
                  className="vn-input"
                />
              </Field>
            </div>
            <Field label="Data de referência / vencimento">
              <input name="date" type="date" defaultValue={editingTransfer.date} className="vn-input" required />
            </Field>
            <label className="mb-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="recurring"
                defaultChecked={Boolean(editingTransfer.recurring)}
                className="accent-primary"
              />
              Repetir todo mês (mensal)
            </label>
            <Btn type="submit" className="w-full">Salvar alterações</Btn>
          </form>
        )}
      </Modal>

      {/* Modal: Desconto na transferência */}
      <Modal
        open={!!discountTransfer}
        onClose={() => setDiscountTransfer(null)}
        title={discountTransfer ? `Desconto — ${discountTransfer.desc || discountTransfer.person} (${monthLabel(month)})` : "Desconto"}
      >
        {discountTransfer && (
          <form onSubmit={saveTransferDiscount}>
            <p className="mb-3 text-xs text-muted-foreground">
              Valor original: {brl(discountTransfer.amount, hide)}. Informe o desconto deste mês ou 0 para remover.
            </p>
            <Field label={`Valor do desconto (${sym})`}>
              <input
                name="discount"
                type="number"
                step="0.01"
                min="0"
                max={fromBrlInput(discountTransfer.amount)}
                defaultValue={fromBrlInput(transferDiscountInMonth(discountTransfer, month))}
                className="vn-input"
                required
              />
            </Field>
            <Btn type="submit" className="w-full">Aplicar desconto</Btn>
          </form>
        )}
      </Modal>

      {f.modal}
    </>
  );
}