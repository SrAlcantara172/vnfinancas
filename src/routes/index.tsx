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
  Bar,
  BarChart,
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
  usedLimit,
  useVn,
  type Transfer,
} from "@/lib/vn-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Visão geral — VnFinanças" },
      { name: "description", content: "Resumo financeiro mensal, saldo em conta, contas, cartões e cofrinho." },
    ],
  }),
  component: () => <Shell title="Visão geral"><Page /></Shell>,
});

const CATEGORY_COLORS: Record<string, string> = {
  Moradia: "#3B82F6",
  Alimentação: "#22C55E",
  Transporte: "#06B6D4",
  Saúde: "#14B8A6",
  Lazer: "#EC4899",
  Educação: "#60A5FA",
  Assinaturas: "#F59E0B",
  Empréstimo: "#6366F1",
  Transferências: "#F43F5E",
  Outros: "#A855F7",
};

const TOOLTIP_STYLE = {
  backgroundColor: "#090d16",
  borderColor: "#1e293b",
  borderWidth: 1,
  borderStyle: "solid" as const,
  borderRadius: "10px",
  color: "#f8fafc",
  fontSize: "12px",
  boxShadow: "0 12px 28px rgba(0, 0, 0, 0.55)",
};

function formatCompactAxis(value: number, sym: string): string {
  if (Math.abs(value) >= 1000) {
    const k = (value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    return `${sym} ${k} mil`;
  }
  return `${sym} ${value}`;
}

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

  const totalCategoriesBrl = Array.from(categoryTotalsBrl.values()).reduce((a, b) => a + b, 0);
  const categoryChartData = Array.from(categoryTotalsBrl.entries())
    .map(([name, amountBrl]) => ({
      name,
      amountBrl,
      value: convertDisplay(amountBrl),
      pct: totalCategoriesBrl > 0 ? Math.round((amountBrl / totalCategoriesBrl) * 100) : 0,
      color: CATEGORY_COLORS[name] ?? "#94A3B8",
    }))
    .sort((a, b) => b.amountBrl - a.amountBrl);

  const currentYm = new Date().toISOString().slice(0, 7);
  const monthlyHistoryData = [-3, -2, -1, 0, 1, 2].map((offset) => {
    const ymKey = addMonths(month, offset);
    const sumM = summary(data, ymKey);
    const spentM = Math.round((sumM.expenses + sumM.transfersTotal) * 100) / 100;
    const isProjection = ymKey > currentYm;
    return {
      monthKey: ymKey,
      label: `${shortMonthLabel(ymKey).replace("./", "/")}${isProjection ? " (proj.)" : ""}`,
      income: convertDisplay(sumM.income),
      spent: convertDisplay(spentM),
      incomeBrl: sumM.income,
      spentBrl: spentM,
      isProjection,
    };
  });

  const now = new Date();
  const dateLine = `${now.toLocaleDateString("pt-BR", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase())}, ${now.getDate()} de ${now.toLocaleDateString("pt-BR", { month: "long" })}`;
  const barColor = committedPct >= 90 ? "#EF4444" : committedPct >= 70 ? "#F59E0B" : "#22C55E";
  const sameProjectedAndAccount = Math.abs(s.free - s.expectedInAccount) < 0.01;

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
    const installments = recurring ? 1 : Math.min(120, Math.max(1, Number(fd.get("installments")) || editingTransfer.installments || 1));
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
    actions.setTransferDiscount(discountTransfer.id, month, Number.isFinite(rawDiscount) && rawDiscount > 0 ? toBrl(rawDiscount) : 0);
    setDiscountTransfer(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400">{dateLine}</p>
          <h1 className="mt-0.5 text-2xl font-semibold text-foreground">Boa noite, {firstName}.</h1>
          <p className="text-sm text-slate-300">Seu resumo financeiro do mês.</p>
        </div>
        <MonthBar />
      </div>

      {/* KPIs principais */}
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <div className={`vn-card ${committedPct >= 90 ? "vn-card-glow-danger" : "vn-card-glow"} rounded-2xl p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium uppercase tracking-wider text-slate-300">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <TrendingUp className="h-3.5 w-3.5 text-success" />
              Saldo livre projetado
            </h2>
            <span className="tabular-nums font-semibold" style={{ color: barColor }}>
              {committedPct}% comprometido
            </span>
          </div>
          <p className={`tabular-nums mt-2 text-3xl font-bold ${s.free < 0 ? "text-destructive" : "text-success"}`}>
            {brl(s.free, hide)}
          </p>
          <p className="mt-1 text-xs text-slate-300">
            Estimativa ao fim do mês após todas as contas, faturas e transferências previstas.
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, committedPct)}%`, background: barColor }} />
          </div>
        </div>

        <div className="vn-card vn-card-glow-blue rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium uppercase tracking-wider text-slate-300">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <Wallet className="h-3.5 w-3.5 text-primary" />
              Deveria ter em conta agora
            </h2>
            <span className="tabular-nums text-primary">{paidPct}% já pago</span>
          </div>
          <p className={`tabular-nums mt-2 text-3xl font-bold ${s.expectedInAccount < 0 ? "text-destructive" : "text-foreground"}`}>
            {brl(s.expectedInAccount, hide)}
          </p>
          <p className="mt-1 text-xs text-slate-300">
            {sameProjectedAndAccount
              ? "Igual ao saldo livre projetado porque nada do mês foi pago ainda."
              : `Renda (${brl(s.income, hide)}) − Já pago (${brl(s.paidOutTotal, hide)}) · Falta: ${brl(s.pendingTotal, hide)}`}
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${paidPct}%` }} />
          </div>
        </div>
      </div>

      {/* Cards de resumo */}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vn-card vn-card-glow rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <h3 className="inline-flex items-center gap-1.5 font-medium">
              <TrendingUp className="h-3.5 w-3.5 text-success" />
              Salário / Renda do mês
            </h3>
            <Link to="/rendas" className="inline-flex items-center gap-0.5 text-primary hover:underline">
              Ver rendas <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="tabular-nums mt-2 text-xl font-semibold text-success">{brl(s.income, hide)}</p>
          <p className="mt-1 text-xs text-slate-400">Entradas registradas</p>
        </div>

        <div className="vn-card vn-card-glow rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <h3 className="inline-flex items-center gap-1.5 font-medium">
              <Receipt className="h-3.5 w-3.5 text-warning" />
              Despesas do mês
            </h3>
            <Link to="/contas" className="inline-flex items-center gap-0.5 text-primary hover:underline">
              Ver contas <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="tabular-nums mt-2 text-xl font-semibold">{brl(s.expenses, hide)}</p>
          <p className="tabular-nums mt-1 text-xs text-slate-400">
            Pago: {brl(s.billsPaid + s.cardsPaid, hide)} · Pendente: {brl(s.pendingTotal, hide)}
          </p>
        </div>

        <div className="vn-card vn-card-glow rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <h3 className="inline-flex items-center gap-1.5 font-medium">
              <PiggyBank className="h-3.5 w-3.5 text-primary" />
              Cofrinho
            </h3>
            <Link to="/investimentos" className="inline-flex items-center gap-0.5 text-primary hover:underline">
              Ver cofrinho <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="tabular-nums mt-2 text-xl font-semibold">{brl(s.piggyTotal, hide)}</p>
          <p className="mt-1 text-xs text-slate-400">
            {data.investments.length === 1 ? "1 reserva guardada" : `${data.investments.length} reservas guardadas`}
          </p>
        </div>

        <div className="vn-card vn-card-glow rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <h3 className="inline-flex items-center gap-1.5 font-medium">
              <ArrowLeftRight className="h-3.5 w-3.5 text-slate-300" />
              Transferências e desejos
            </h3>
            <Link to="/transferencias" className="inline-flex items-center gap-0.5 text-primary hover:underline">
              Transferências <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="tabular-nums mt-2 text-xl font-semibold">{brl(s.transfersTotal, hide)}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400">
            <Gift className="h-3 w-3 shrink-0" />
            <span>
              {s.transfersCount === 1 ? "1 transferência" : `${s.transfersCount} transferências`} ·{" "}
              {activeWishes.length === 1 ? "1 desejo" : `${activeWishes.length} desejos`}
            </span>
          </p>
        </div>
      </div>

      {/* Previsão + Cartões (com barra de limite/uso) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <CardBox title="Previsão de fechamento do mês" sub={monthLabel(month)} className="vn-card-glow">
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Renda do mês</span>
              <span className="tabular-nums font-medium text-success">{brl(s.income, hide)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">− Contas do mês (pago {brl(s.billsPaid, hide)})</span>
              <span className="tabular-nums">{brl(s.billsTotal, hide)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">− Faturas de cartão (pago {brl(s.cardsPaid, hide)})</span>
              <span className="tabular-nums">{brl(s.cards, hide)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">− Transferências</span>
              <span className="tabular-nums">{brl(s.transfersTotal, hide)}</span>
            </div>
          </div>
        </CardBox>

        <CardBox
          title="Cartões"
          sub={`Fatura de ${monthLabel(month)}`}
          className="vn-card-glow"
          action={<Link to="/cartoes" className="text-xs text-primary hover:underline">Ver cartões</Link>}
        >
          {creditCards.length === 0 && mealCards.length === 0 ? (
            <Empty>Nenhum cartão cadastrado.</Empty>
          ) : (
            <div className="space-y-3">
              {creditCards.map((c) => {
                const nowInv = invoice(data, c.id, month);
                const nextInv = invoice(data, c.id, addMonths(month, 1));
                const paid = isInvoicePaid(c, month, data);
                const used = usedLimit(data, c.id, month);
                const pctUsed = c.limit > 0 ? Math.min(100, Math.round((used / c.limit) * 100)) : 0;
                return (
                  <div key={c.id} className="rounded-xl border border-border bg-background/40 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium">
                        <CreditCard className="h-4 w-4 shrink-0 text-primary" />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <button
                        type="button"
                        title="Marca a fatura inteira do mês como paga (diferente de conferir uma compra individual)"
                        onClick={() => actions.toggleInvoicePaid(c.id, month)}
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          paid ? "bg-success/15 text-success" : "bg-muted text-slate-300 hover:text-foreground"
                        }`}
                      >
                        {paid ? "Fatura paga" : "Marcar fatura como paga"}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-400">Fatura atual</span>
                        <p className={`tabular-nums font-medium ${paid ? "text-success" : "text-warning"}`}>{brl(nowInv, hide)}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Próxima fatura</span>
                        <p className="tabular-nums font-medium">{brl(nextInv, hide)}</p>
                      </div>
                    </div>
                    {c.limit > 0 && (
                      <div className="mt-2">
                        <div className="mb-1 flex justify-between text-[11px] text-slate-400">
                          <span>Limite usado: {pctUsed}%</span>
                          <span className="tabular-nums">{brl(used, hide)} / {brl(c.limit, hide)}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${pctUsed}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {mealCards.map((c) => {
                const { available, spent } = mealAvailableInMonth(data, c, month);
                return (
                  <div key={c.id} className="rounded-xl border border-border bg-background/40 p-3">
                    <div className="mb-1 flex items-center justify-between text-sm font-medium">
                      <span>{c.name}</span>
                      <span className="text-xs text-slate-400">Vale-refeição</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-400">Disponível</span>
                        <p className="tabular-nums font-medium text-success">{brl(available, hide)}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Gasto</span>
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

      {/* Pendências do mês */}
      <div className="mt-4">
        <CardBox
          title="Pendências do mês"
          sub="Contas ainda não marcadas como pagas"
          icon={<CalendarDays className="h-4 w-4" />}
          className="vn-card-glow"
          action={<Link to="/contas" className="text-xs text-primary hover:underline">Ver todas</Link>}
        >
          {upcomingBills.length === 0 ? (
            <Empty>Todas as contas do mês estão pagas.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {upcomingBills.map((b) => {
                const val = billEffectiveAmount(b, month);
                const disc = billDiscountInMonth(b, month);
                const catColor = CATEGORY_COLORS[b.category] ?? "#94A3B8";
                return (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{b.desc}</p>
                      <p className="inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                        <span>Dia {b.due.slice(8, 10) || "10"}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: catColor }} />
                          {b.category}
                        </span>
                        {disc > 0 && <span className="text-success">· desconto {brl(disc, hide)}</span>}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums font-medium text-warning">{brl(val, hide)}</span>
                      <Btn variant="ghost" onClick={() => actions.toggleBillPaid(b.id, month)}>Pagar</Btn>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBox>
      </div>

      {/* Transferências do mês */}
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
          action={<Link to="/transferencias" className="text-xs text-primary hover:underline">Ver todas</Link>}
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
                const catName = t.category || "Transferências";
                const catColor = CATEGORY_COLORS[catName] ?? "#94A3B8";
                const titleText = t.desc && t.desc.trim() && t.desc !== t.person ? `${t.desc} · ${t.person}` : t.person;

                return (
                  <li
                    key={t.id}
                    className={`flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm ${done ? "opacity-80" : ""}`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium text-foreground">{titleText}</p>
                        {recurring && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs text-slate-300">
                            <Repeat className="h-3 w-3" />mensal
                          </span>
                        )}
                        {!recurring && count > 1 && (
                          <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-slate-300">
                            {instNum}/{count}
                            {endMonth ? ` · acaba em ${shortMonthLabel(endMonth)}` : ""}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                        <span>Para: <strong className="font-medium text-slate-200">{t.person}</strong></span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: catColor }} />
                          {catName}
                        </span>
                        {!recurring && count > 1 && (
                          <span>· restante <strong className="tabular-nums text-slate-200">{brl(remaining, hide)}</strong></span>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="tabular-nums mr-1 font-medium">{brl(effective, hide)}</span>
                      <button
                        type="button"
                        onClick={() => actions.toggleTransferDone(t.id, month)}
                        className={`min-h-9 rounded-full px-2.5 py-1 text-xs font-medium ${
                          done ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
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
                        aria-label="Aplicar desconto no mês"
                        title="Aplicar desconto no mês"
                        onClick={() => setDiscountTransfer(t)}
                        className={`grid h-9 w-9 place-items-center rounded hover:bg-accent ${discount > 0 ? "text-success" : "text-slate-300"}`}
                      >
                        <Percent className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Editar transferência"
                        title="Editar transferência"
                        onClick={() => setEditingTransfer(t)}
                        className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:bg-accent"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Excluir transferência"
                        title="Excluir transferência"
                        onClick={() => actions.remove("transfers", t.id)}
                        className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBox>
      </div>

      {/* Gráficos por último */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <CardBox title="Gastos por categoria" sub={`Distribuição em ${monthLabel(month)}`} className="vn-card-glow">
          {categoryChartData.length === 0 ? (
            <Empty>Nenhum gasto categorizado neste mês.</Empty>
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-2">
              <div className="relative h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="#090d16"
                      strokeWidth={1.5}
                    >
                      {categoryChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      wrapperStyle={{ outline: "none", zIndex: 30 }}
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: "#f8fafc" }}
                      labelStyle={{ color: "#cbd5e1", fontWeight: 600 }}
                      formatter={(val: unknown, name: unknown) => [brl(toBrl(Number(val) || 0), hide), String(name ?? "")]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] text-slate-400">Total</span>
                  <span className="tabular-nums text-xs font-semibold text-foreground">{brl(totalCategoriesBrl, hide)}</span>
                </div>
              </div>

              <ul className="space-y-2 text-xs">
                {categoryChartData.map((item) => (
                  <li key={item.name} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="truncate text-slate-200">{item.name}</span>
                      <span className="text-slate-400">({item.pct}%)</span>
                    </span>
                    <span className="tabular-nums shrink-0 font-medium">{brl(item.amountBrl, hide)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardBox>

        <CardBox title="Recebido vs. Gastos por mês" sub="Histórico e projeção (meses futuros em destaque)" className="vn-card-glow">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyHistoryData} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#cbd5e1", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  width={76}
                  tick={{ fill: "#cbd5e1", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => formatCompactAxis(v, sym)}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148,163,184,0.08)" }}
                  wrapperStyle={{ outline: "none", zIndex: 30 }}
                  contentStyle={TOOLTIP_STYLE}
                  itemStyle={{ color: "#f8fafc" }}
                  labelStyle={{ color: "#cbd5e1", fontWeight: 600 }}
                  formatter={(val: unknown, name: unknown) => [
                    brl(toBrl(Number(val) || 0), hide),
                    name === "income" ? "Recebido" : "Gastos",
                  ]}
                />
                <Bar dataKey="income" name="income" radius={[6, 6, 0, 0]} maxBarSize={24}>
                  {monthlyHistoryData.map((entry) => (
                    <Cell
                      key={`${entry.monthKey}-in`}
                      fill="#22C55E"
                      fillOpacity={entry.isProjection ? 0.45 : 0.95}
                      stroke={entry.isProjection ? "#22C55E" : "none"}
                      strokeDasharray={entry.isProjection ? "3 3" : undefined}
                    />
                  ))}
                </Bar>
                <Bar dataKey="spent" name="spent" radius={[6, 6, 0, 0]} maxBarSize={24}>
                  {monthlyHistoryData.map((entry) => (
                    <Cell
                      key={`${entry.monthKey}-out`}
                      fill="#F59E0B"
                      fillOpacity={entry.isProjection ? 0.45 : 0.95}
                      stroke={entry.isProjection ? "#F59E0B" : "none"}
                      strokeDasharray={entry.isProjection ? "3 3" : undefined}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-slate-300">
            <span>Recebido: <strong className="tabular-nums text-success">{brl(s.income, hide)}</strong></span>
            <span>Gastos: <strong className="tabular-nums text-warning">{brl(totalOutMonth, hide)}</strong></span>
          </div>
        </CardBox>
      </div>

      {/* Modais de transferência */}
      <Modal open={!!editingTransfer} onClose={() => setEditingTransfer(null)} title="Editar transferência">
        {editingTransfer && (
          <form onSubmit={saveTransferEdit}>
            <Field label="Pessoa">
              <input name="person" defaultValue={editingTransfer.person} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Descrição">
                <input name="desc" defaultValue={editingTransfer.desc ?? editingTransfer.person} className="vn-input" />
              </Field>
              <Field label="Categoria">
                <select name="category" defaultValue={editingTransfer.category || "Outros"} className="vn-input">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor (${sym})`}>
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
              <Field label="Parcelas">
                <input name="installments" type="number" min={1} max={120} defaultValue={editingTransfer.installments || 1} className="vn-input" />
              </Field>
            </div>
            <Field label="Vencimento">
              <input name="date" type="date" defaultValue={editingTransfer.date} className="vn-input" required />
            </Field>
            <label className="mb-4 flex items-center gap-2 text-sm">
              <input type="checkbox" name="recurring" defaultChecked={Boolean(editingTransfer.recurring)} className="accent-primary" />
              Repetir todo mês (mensal)
            </label>
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setEditingTransfer(null)} className="flex-1">Cancelar</Btn>
              <Btn type="submit" className="flex-1">Salvar alterações</Btn>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={!!discountTransfer}
        onClose={() => setDiscountTransfer(null)}
        title={discountTransfer ? `Desconto — ${discountTransfer.desc || discountTransfer.person}` : "Desconto"}
      >
        {discountTransfer && (
          <form onSubmit={saveTransferDiscount}>
            <Field label={`Desconto no mês (${sym})`}>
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
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setDiscountTransfer(null)} className="flex-1">Cancelar</Btn>
              <Btn type="submit" className="flex-1">Aplicar desconto</Btn>
            </div>
          </form>
        )}
      </Modal>

      {f.modal}
    </>
  );
}