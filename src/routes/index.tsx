import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeftRight, CalendarClock, CalendarDays, CheckCircle2, CreditCard, Gift, PiggyBank, Receipt, TrendingUp, Utensils, Wallet } from "lucide-react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";
import { Shell, MonthBar } from "@/components/vn/shell";
import { CardBox, Empty } from "@/components/vn/ui";
import {
  actions,
  addMonths,
  billInstallmentNum,
  brl,
  installmentIn,
  invoicePending,
  isBillPaid,
  isInvoicePaid,
  isMealCard,
  mealAvailableInMonth,
  monthDiff,
  monthLabel,
  summary,
  usedLimit,
  useVn,
} from "@/lib/vn-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Visão geral — VnFinanças" },
      { name: "description", content: "Resumo do mês: renda, saldo livre, despesas, cartões e vencimentos." },
      { property: "og:title", content: "Visão geral — VnFinanças" },
      { property: "og:description", content: "Resumo do mês: renda, saldo livre, despesas, cartões e vencimentos." },
    ],
  }),
  component: () => <Shell title="Visão geral"><Overview /></Shell>,
});

const COLORS = ["#22C55E", "#F59E0B", "#38BDF8", "var(--chart-4)", "var(--chart-5)", "oklch(0.6 0.15 300)", "oklch(0.7 0.12 200)", "oklch(0.55 0.1 120)", "oklch(0.65 0.14 40)"];

function freeMood(free: number, income: number, committedPct: number) {
  if (free < 0) {
    return {
      text: "Saldo no vermelho este mês — segura as pontas que no fim dá tudo certo: nada quebrado, nada faltando, nada fora do lugar.",
      tone: "text-destructive",
    };
  }
  if (committedPct >= 90 || (income > 0 && free < income * 0.2)) {
    return {
      text: committedPct >= 90
        ? `${committedPct}% da renda já comprometida — margem bem curta para o resto do mês.`
        : "Saldo no azul, mas curtinho — melhor guardar um pouco e maneirar.",
      tone: "text-warning",
    };
  }
  return {
    text: "Tudo certo por aqui: sobra boa, tá podendo gastar com tranquilidade.",
    tone: "text-success",
  };
}

function expensesMood(pending: number, total: number, hasOverdue: boolean) {
  if (total <= 0) {
    return {
      text: "Nenhuma despesa registrada neste mês.",
      tone: "text-muted-foreground",
    };
  }
  if (pending <= 0) {
    return {
      text: "Tudo pago por aqui, mês em dia!",
      tone: "text-success",
    };
  }
  if (hasOverdue) {
    return {
      text: "Opa, ainda tem coisa pendente por aqui.",
      tone: "text-warning",
    };
  }
  return {
    text: "Ainda não venceu, tudo na paz — mas vale ficar de olho.",
    tone: "text-muted-foreground",
  };
}

function Stat({
  label,
  value,
  hint,
  linkTo,
  linkLabel,
  icon,
  tone = "",
}: {
  label: string;
  value: string;
  hint: ReactNode;
  linkTo?: string;
  linkLabel?: string;
  icon: ReactNode;
  tone?: string;
}) {
  return (
    <div className="vn-card flex flex-col justify-between p-4 transition-all duration-200">
      <div className="mb-3 flex items-start justify-between gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 leading-snug">{label}</span>
        <div className="flex shrink-0 items-center gap-2">
          {linkTo && linkLabel && (
            <Link to={linkTo} className="whitespace-nowrap font-medium text-primary hover:underline">
              {linkLabel}
            </Link>
          )}
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border">{icon}</span>
        </div>
      </div>
      <div>
        <p className={`tabular-nums text-lg font-semibold tracking-tight sm:text-xl ${tone}`}>{value}</p>
        <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-36 rounded-2xl border border-border bg-card/60" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-28 rounded-xl border border-border bg-card/60" />
        <div className="h-28 rounded-xl border border-border bg-card/60" />
        <div className="h-28 rounded-xl border border-border bg-card/60" />
        <div className="h-28 rounded-xl border border-border bg-card/60" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-56 rounded-xl border border-border bg-card/60" />
        <div className="h-56 rounded-xl border border-border bg-card/60" />
      </div>
    </div>
  );
}

function Overview() {
  const { user, data, month, hide, loadingData } = useVn();
  const s = summary(data, month);
  const h = new Date().getHours();
  const greet = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";

  if (loadingData && data.incomes.length === 0 && data.bills.length === 0 && data.cards.length === 0) {
    return <OverviewSkeleton />;
  }

  const cats: Record<string, number> = {};
  data.bills
    .filter((b) => billInstallmentNum(b, month) > 0)
    .forEach((b) => {
      const cat = b.category || "Outros";
      cats[cat] = (cats[cat] ?? 0) + b.amount;
    });
  data.purchases
    .filter((p) => !isMealCard(data, p.cardId))
    .forEach((p) => {
      const v = installmentIn(p, month);
      if (v > 0) {
        const cat = p.category || "Outros";
        cats[cat] = (cats[cat] ?? 0) + v;
      }
    });
  const transfersTotal = data.transfers
    .filter((t) => t.date.startsWith(month))
    .reduce((acc, t) => acc + t.amount, 0);
  if (transfersTotal > 0) {
    cats["Transferências"] = (cats["Transferências"] ?? 0) + transfersTotal;
  }
  const pie = Object.entries(cats)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const bars = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(month, i - 5);
    const x = summary(data, m);
    return {
      name: monthLabel(m).slice(0, 3),
      Renda: Math.max(0, x.income),
      Despesas: Math.max(0, x.expenses + x.transfersTotal),
    };
  });

  // Parcelas futuras + assinaturas recorrentes no cartão nos próximos meses
  const futureInstallments = data.purchases
    .filter((p) => !isMealCard(data, p.cardId) && !p.recurring)
    .flatMap((p) =>
      Array.from({ length: p.installments }, (_, i) => ({
        m: addMonths(p.month, i),
        v: p.amount / p.installments,
      })).filter((x) => monthDiff(month, x.m) > 0),
    );

  const cardSubscriptions = data.purchases.filter((p) => !isMealCard(data, p.cardId) && p.recurring);
  const futureSubsPerMonth = cardSubscriptions.reduce((acc, p) => acc + p.amount, 0);
  const horizonMonths = Array.from({ length: 6 }, (_, idx) => addMonths(month, idx + 1));

  const byMonth: Record<string, number> = {};
  futureInstallments.forEach((x) => {
    byMonth[x.m] = (byMonth[x.m] ?? 0) + x.v;
  });
  if (futureSubsPerMonth > 0) {
    horizonMonths.forEach((m) => {
      byMonth[m] = (byMonth[m] ?? 0) + futureSubsPerMonth;
    });
  }

  const installmentsFutureTotal = futureInstallments.reduce((a, x) => a + x.v, 0);
  const futureTotal = installmentsFutureTotal + futureSubsPerMonth * horizonMonths.length;

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const lim = new Date(now);
  lim.setDate(lim.getDate() + 7);
  const inRange = (d: Date) => d >= now && d <= lim;
  const [selYear, selMonth] = month.split("-").map(Number);

  const billDues = data.bills
    .filter((b) => billInstallmentNum(b, month) > 0 && b.due.startsWith(month) && !isBillPaid(b, month))
    .map((b) => ({ id: b.id, name: b.desc, date: new Date(b.due + "T00:00"), v: b.amount }))
    .filter((x) => inRange(x.date));

  const cardDues = data.cards
    .filter((c) => c.kind !== "meal" && !isInvoicePaid(c, month, data))
    .map((c) => {
      const maxDay = new Date(selYear!, selMonth!, 0).getDate();
      const dueDate = new Date(selYear!, selMonth! - 1, Math.min(c.dueDay, maxDay));
      return { id: c.id, name: `Fatura ${c.name}`, date: dueDate, v: invoicePending(data, c.id, month) };
    })
    .filter((x) => inRange(x.date) && x.v > 0);

  const dues = [...billDues, ...cardDues].sort((a, b) => +a.date - +b.date);

  const hasOverdueBill = data.bills.some(
    (b) => billInstallmentNum(b, month) > 0 && b.due.startsWith(month) && !isBillPaid(b, month) && new Date(b.due + "T00:00") < now,
  );
  const hasOverdueCard = data.cards.some((c) => {
    if (c.kind === "meal" || isInvoicePaid(c, month, data) || invoicePending(data, c.id, month) <= 0) return false;
    const maxDay = new Date(selYear!, selMonth!, 0).getDate();
    const dueDate = new Date(selYear!, selMonth! - 1, Math.min(c.dueDay, maxDay));
    return dueDate < now;
  });
  const hasOverdue = hasOverdueBill || hasOverdueCard;

  const totalOut = s.expenses + s.transfersTotal;
  const committedPct = s.income > 0 ? Math.min(100, Math.max(0, Math.round((totalOut / s.income) * 100))) : totalOut > 0 ? 100 : 0;
  const forecast = s.income - totalOut;
  const mood = freeMood(s.free, s.income, committedPct);
  const expMood = expensesMood(s.pendingTotal, s.expenses, hasOverdue);
  const activeWishes = data.wishes.filter((w) => !w.completed);
  const tip = {
    contentStyle: {
      background: "var(--card)",
      border: "1px solid var(--border)",
      borderRadius: 8,
      fontSize: 12,
      color: "var(--foreground)",
    },
    labelStyle: { color: "var(--foreground)", fontWeight: 600 },
    itemStyle: { color: "var(--foreground)" },
    formatter: (v: number) => brl(v, hide),
  };

  const committedBarColor =
    committedPct >= 90 ? "#EF4444" : committedPct >= 75 ? "#F59E0B" : "#22C55E";

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs capitalize text-muted-foreground">
            {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {greet}, {user?.name.split(" ")[0]}.
          </h1>
          <p className="text-sm text-muted-foreground">Seu resumo financeiro do mês.</p>
        </div>
        <MonthBar />
      </div>

      {/* Cartão Hero de Saldo Livre */}
      <div
        className="mb-4 rounded-2xl border border-white/10 p-5 transition-all duration-200 sm:p-6"
        style={{
          background:
            s.free < 0
              ? "radial-gradient(90% 120% at 100% 0%, rgba(239, 68, 68, 0.14) 0%, rgba(15, 23, 42, 0.65) 60%, var(--card) 100%)"
              : "radial-gradient(90% 120% at 100% 0%, rgba(56, 189, 248, 0.16) 0%, rgba(34, 197, 94, 0.10) 42%, var(--card) 100%)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <PiggyBank className="h-4 w-4 text-primary" />
              <span>Saldo livre a gastar</span>
            </div>
            <p className={`tabular-nums mt-2 text-3xl font-bold tracking-tight sm:text-4xl ${s.free < 0 ? "text-destructive" : "text-foreground"}`}>
              {brl(s.free, hide)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Renda − despesas − transferências</p>
          </div>

          <div className="w-full sm:w-64">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">Renda comprometida</span>
              <span className={`tabular-nums font-semibold ${committedPct >= 90 ? "text-destructive" : committedPct >= 75 ? "text-warning" : "text-success"}`}>
                {committedPct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${committedPct}%`,
                  backgroundColor: committedBarColor,
                }}
              />
            </div>
          </div>
        </div>

        <p className={`mt-4 border-t border-white/10 pt-3 text-xs font-medium sm:text-sm ${mood.tone}`}>
          {mood.text}
        </p>
      </div>

      {/* 4 Cards Secundários */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Salário / Renda do mês"
          value={brl(s.income, hide)}
          hint="Entradas registradas"
          linkTo="/rendas"
          linkLabel="Ver rendas"
          icon={<Wallet className="h-3.5 w-3.5" />}
          tone="text-success"
        />
        <Stat
          label="Despesas do mês"
          value={brl(s.expenses, hide)}
          hint={
            <>
              <span className="tabular-nums block">Pendente {brl(s.pendingTotal, hide)}</span>
              <span className={`mt-1 block font-medium ${expMood.tone}`}>{expMood.text}</span>
            </>
          }
          linkTo="/contas"
          linkLabel="Ver contas"
          icon={<Receipt className="h-3.5 w-3.5" />}
          tone="text-warning"
        />
        <Stat
          label="Cofrinho"
          value={brl(s.piggyTotal, hide)}
          hint={`${data.investments.length} aplicação(ões) guardada(s)`}
          linkTo="/investimentos"
          linkLabel="Ver cofrinho"
          icon={<PiggyBank className="h-3.5 w-3.5 text-success" />}
          tone="text-success"
        />
        <Stat
          label="Transferências / Pessoas"
          value={brl(s.transfersTotal, hide)}
          hint={`${s.transfersCount} transferência(s) · ${activeWishes.length} desejo(s)`}
          linkTo="/transferencias"
          linkLabel="Transf."
          icon={<ArrowLeftRight className="h-3.5 w-3.5" />}
        />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <CardBox title="Previsão de fechamento do mês" sub={monthLabel(month)} icon={<TrendingUp className="h-4 w-4" />}>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between"><span className="text-muted-foreground">Renda do mês</span><span className="tabular-nums text-success">{brl(s.income, hide)}</span></li>
            <li className="flex justify-between"><span className="text-muted-foreground">− Contas do mês</span><span className="tabular-nums">{brl(s.billsTotal, hide)}</span></li>
            <li className="flex justify-between"><span className="text-muted-foreground">− Faturas de cartão</span><span className="tabular-nums">{brl(s.cards, hide)}</span></li>
            <li className="flex justify-between"><span className="text-muted-foreground">− Transferências</span><span className="tabular-nums">{brl(s.transfersTotal, hide)}</span></li>
          </ul>
          <div className="mt-4 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">= Saldo livre projetado</span>
              <span className={`tabular-nums text-2xl font-semibold ${forecast < 0 ? "text-destructive" : "text-success"}`}>{brl(forecast, hide)}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {committedPct}% da renda comprometida neste fechamento.
            </p>
          </div>
        </CardBox>

        <CardBox title="Cartões" sub={`Fatura de ${monthLabel(month)}`} action={<Link to="/cartoes" className="text-xs text-primary hover:underline">Ver cartões</Link>}>
          {data.cards.length === 0 ? (
            <Empty>Nenhum cartão cadastrado.</Empty>
          ) : (
            <div className="space-y-3">
              {data.cards.map((c) => {
                if (c.kind === "meal") {
                  const { available, carryover, spent } = mealAvailableInMonth(data, c, month);
                  return (
                    <div key={c.id} className="vn-physical-card rounded-xl p-3.5 transition-all duration-200">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-2 text-sm font-medium"><Utensils className="h-4 w-4 text-primary" />{c.name}</p>
                        {carryover > 0 && <span className="tabular-nums text-[11px] text-success">+{brl(carryover, hide)} do mês ant.</span>}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div><p className="text-muted-foreground">Quanto ainda tem</p><p className={`tabular-nums font-medium ${available < 0 ? "text-destructive" : "text-success"}`}>{brl(available, hide)}</p></div>
                        <div><p className="text-muted-foreground">Quanto já gastou</p><p className="tabular-nums font-medium text-warning">{brl(spent, hide)}</p></div>
                      </div>
                    </div>
                  );
                }

                const paid = isInvoicePaid(c, month, data);
                const used = usedLimit(data, c.id, month);
                const freeLimit = c.limit - used;
                const usagePct = c.limit > 0 ? Math.min(100, Math.max(0, Math.round((used / c.limit) * 100))) : 0;

                return (
                  <div
                    key={c.id}
                    className={`vn-physical-card rounded-xl p-3.5 transition-all duration-200 ${paid ? "border-success/30 bg-success/5" : ""}`}
                  >
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 shrink-0 text-primary" />
                        <span className="text-sm font-medium">{c.name}</span>
                        {c.last4 && <span className="tabular-nums rounded bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">•••• {c.last4}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={() => actions.toggleInvoicePaid(c.id, month)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition-all duration-200 ${
                          paid
                            ? "border-success/40 bg-success/15 text-success hover:bg-success/25"
                            : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {paid ? "Fatura paga" : "Marcar como pago"}
                      </button>
                    </div>

                    <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${usagePct}%`,
                          backgroundColor: usagePct >= 85 ? "#EF4444" : usagePct >= 60 ? "#F59E0B" : "#38BDF8",
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-muted-foreground">Limite livre</p>
                        <p className={`tabular-nums ${freeLimit < 0 ? "text-destructive font-medium" : ""}`}>{brl(freeLimit, hide)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Fatura atual</p>
                        <p className={`tabular-nums font-medium ${paid ? "text-success" : "text-warning"}`}>{brl(invoicePending(data, c.id, month), hide)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Próxima fatura</p>
                        <p className="tabular-nums">{brl(invoicePending(data, c.id, addMonths(month, 1)), hide)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBox>

        <CardBox
          title="Compromissos futuros"
          sub={futureSubsPerMonth > 0 ? `Parcelas + assinaturas (${brl(futureSubsPerMonth, hide)}/mês)` : "Parcelas nos próximos meses"}
          icon={<CalendarClock className="h-4 w-4" />}
        >
          <p className="tabular-nums mb-3 text-2xl font-semibold">{brl(futureTotal, hide)}</p>
          {futureTotal === 0 ? (
            <Empty>Nenhum compromisso futuro. Parcelas e assinaturas no cartão aparecem aqui.</Empty>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {Object.entries(byMonth).sort().slice(0, 5).map(([m, v]) => (
                <li key={m} className="flex justify-between">
                  <span className="capitalize text-muted-foreground">{monthLabel(m)}</span>
                  <span className="tabular-nums">{brl(v, hide)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardBox>

        <CardBox
          title="Vencimentos nos próximos 7 dias"
          sub="Contas pendentes e faturas"
          icon={<CalendarDays className="h-4 w-4" />}
          action={
            <Link to="/desejos" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <Gift className="h-3.5 w-3.5" />Desejos
            </Link>
          }
        >
          {dues.length === 0 ? (
            <Empty>Nenhum vencimento nos próximos 7 dias.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {dues.map((d) => (
                <li key={d.id} className="flex justify-between py-2 text-sm">
                  <span>{d.name} <span className="text-xs text-muted-foreground">{d.date.toLocaleDateString("pt-BR")}</span></span>
                  <span className="tabular-nums text-warning">{brl(d.v, hide)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardBox>
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <CardBox title="Gastos por categoria" sub="Contas, cartões e transferências">
          {pie.length === 0 ? (
            <Empty>Sem despesas neste mês.</Empty>
          ) : (
            <div className="h-64">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={pie} dataKey="value" nameKey="name" innerRadius={60} outerRadius={90} stroke="var(--card)" paddingAngle={2}>
                    {pie.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip {...tip} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-3 text-xs">
            {pie.map((p, i) => (
              <span key={p.name} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                {p.name}
              </span>
            ))}
          </div>
        </CardBox>

        <CardBox title="Evolução mensal" sub="Últimos 6 meses">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={bars}>
                <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis hide domain={[0, "auto"]} />
                <Tooltip {...tip} cursor={{ fill: "var(--accent)" }} />
                <Bar dataKey="Renda" fill="#22C55E" radius={[4, 4, 0, 0]} minPointSize={2} />
                <Bar dataKey="Despesas" fill="#38BDF8" radius={[4, 4, 0, 0]} minPointSize={2} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardBox>
      </div>
    </>
  );
}