import { BarChart3, PieChart, TrendingUp } from "lucide-react";
import { CardBox, Empty } from "@/components/vn/ui";
import { formatMoney } from "@/lib/format-and-carry";
import { shortMonthLabel } from "@/lib/vn-store";

export interface SixMonthBarPoint {
  month: string;
  income: number;
  expenses: number;
  isCurrent: boolean;
  isProjected: boolean;
  beforeStart: boolean;
}

export interface CategorySlice {
  category: string;
  total: number;
  prevTotal: number;
  color: string;
}

export interface BalanceSeriesPoint {
  month: string;
  balance: number;
  isSelected: boolean;
  beforeStart: boolean;
}

function fmtCurrency(v: number, opts: { hide: boolean; currency: "BRL" | "EUR"; rate: number }) {
  return formatMoney(v, { hide: opts.hide, currency: opts.currency, rate: opts.rate });
}

export function IncomeVsExpensesChart({
  points,
  hide,
  currency,
  rate,
}: {
  points: SixMonthBarPoint[];
  hide: boolean;
  currency: "BRL" | "EUR";
  rate: number;
}) {
  const hasAny = points.some((p) => !p.beforeStart && (p.income > 0 || p.expenses > 0));
  const maxVal = Math.max(1, ...points.map((p) => (p.beforeStart ? 0 : Math.max(p.income, p.expenses))));

  return (
    <CardBox
      title="Recebido × Gastos"
      sub="Últimos 6 meses · meses antes da data-base ficam zerados"
      icon={<BarChart3 className="h-4 w-4" />}
    >
      {!hasAny ? (
        <Empty icon={<BarChart3 className="h-5 w-5" />} title="Sem histórico no período">
          Os comparativos aparecem a partir da data-base configurada.
        </Empty>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Recebido
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Gastos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-300 bg-slate-300/25" />{" "}
              Projeção (proj.)
            </span>
          </div>
          <div className="grid grid-cols-6 items-end gap-2 pt-2">
            {points.map((p) => {
              const incPct = p.beforeStart ? 0 : Math.round((p.income / maxVal) * 100);
              const expPct = p.beforeStart ? 0 : Math.round((p.expenses / maxVal) * 100);
              const label = `${shortMonthLabel(p.month)}${p.isProjected ? " (proj.)" : ""}`;
              return (
                <div
                  key={p.month}
                  title={
                    p.beforeStart
                      ? `${shortMonthLabel(p.month)}: fora da data-base`
                      : `${label} — Recebido: ${fmtCurrency(p.income, { hide, currency, rate })} · Gastos: ${fmtCurrency(p.expenses, { hide, currency, rate })}`
                  }
                  className={`flex flex-col items-center rounded-xl p-1.5 ${
                    p.isCurrent ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-muted/40"
                  }`}
                >
                  <div className="flex h-36 w-full items-end justify-center gap-1">
                    <div
                      className={`w-2.5 sm:w-3 rounded-t-md ${
                        p.isProjected ? "border border-dashed border-emerald-300/80 bg-emerald-400/25" : "bg-emerald-400"
                      }`}
                      style={{ height: `${Math.max(p.beforeStart ? 0 : 4, incPct)}%` }}
                    />
                    <div
                      className={`w-2.5 sm:w-3 rounded-t-md ${
                        p.isProjected ? "border border-dashed border-amber-300/80 bg-amber-400/25" : "bg-amber-400"
                      }`}
                      style={{ height: `${Math.max(p.beforeStart ? 0 : 4, expPct)}%` }}
                    />
                  </div>
                  <span className="mt-2 max-w-full truncate text-[10.5px] tabular-nums text-slate-300">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </CardBox>
  );
}

export function WhereMoneyWentDonut({
  slices,
  selectedCategory,
  onSelectCategory,
  hide,
  currency,
  rate,
}: {
  slices: CategorySlice[];
  selectedCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
  hide: boolean;
  currency: "BRL" | "EUR";
  rate: number;
}) {
  const total = slices.reduce((acc, s) => acc + s.total, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <CardBox
      title="Para onde foi o dinheiro"
      sub={selectedCategory ? `Filtro ativo: ${selectedCategory}` : "Toque numa categoria para filtrar"}
      icon={<PieChart className="h-4 w-4" />}
      action={
        selectedCategory && (
          <button type="button" onClick={() => onSelectCategory(null)} className="min-h-9 rounded-lg px-2 text-xs text-primary hover:bg-accent">
            Limpar
          </button>
        )
      }
    >
      {slices.length === 0 || total <= 0 ? (
        <Empty icon={<PieChart className="h-5 w-5" />} title="Sem gastos categorizados">
          As fatias aparecem quando houver lançamentos.
        </Empty>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <div className="relative h-36 w-36 shrink-0">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img" aria-label="Rosca de gastos por categoria">
              <circle cx="70" cy="70" r={radius} fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="16" />
              {slices.map((s) => {
                const dash = (s.total / total) * circumference;
                const dashOffset = -offsetAcc;
                offsetAcc += dash;
                const active = !selectedCategory || selectedCategory === s.category;
                return (
                  <circle
                    key={s.category}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={selectedCategory === s.category ? 19 : 16}
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    opacity={active ? 1 : 0.25}
                    className="cursor-pointer transition-opacity"
                    onClick={() => onSelectCategory(selectedCategory === s.category ? null : s.category)}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10.5px] text-slate-400">Total</span>
              <span className="tabular-nums text-xs font-semibold text-foreground">
                {fmtCurrency(total, { hide, currency, rate })}
              </span>
            </div>
          </div>
          <ul className="w-full flex-1 space-y-1.5">
            {slices.slice(0, 6).map((s) => {
              const pct = Math.round((s.total / total) * 100);
              const isSelected = selectedCategory === s.category;
              return (
                <li key={s.category}>
                  <button
                    type="button"
                    onClick={() => onSelectCategory(isSelected ? null : s.category)}
                    className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-xs ${
                      isSelected ? "bg-primary/15 ring-1 ring-primary/50" : "hover:bg-muted/60"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                      <span className="truncate text-slate-200">{s.category}</span>
                    </span>
                    <span className="tabular-nums shrink-0 text-slate-300">
                      {pct}% · {fmtCurrency(s.total, { hide, currency, rate })}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </CardBox>
  );
}

export function BalanceOverTimeAreaCard({
  points,
  hide,
  currency,
  rate,
}: {
  points: BalanceSeriesPoint[];
  hide: boolean;
  currency: "BRL" | "EUR";
  rate: number;
}) {
  const valid = points.filter((p) => !p.beforeStart);
  if (valid.length === 0) {
    return (
      <CardBox title="Saldo ao longo dos meses" sub="A partir da data-base" icon={<TrendingUp className="h-4 w-4" />}>
        <Empty icon={<TrendingUp className="h-5 w-5" />} title="Sem série disponível">
          Selecione um mês a partir da data-base.
        </Empty>
      </CardBox>
    );
  }
  const w = 420;
  const h = 132;
  const padX = 24;
  const padY = 18;
  const minV = Math.min(0, ...valid.map((p) => p.balance));
  const maxV = Math.max(1, ...valid.map((p) => p.balance));
  const span = Math.max(1, maxV - minV);
  const coords = valid.map((p, idx) => ({
    ...p,
    x: valid.length === 1 ? w / 2 : padX + (idx / (valid.length - 1)) * (w - padX * 2),
    y: padY + (1 - (p.balance - minV) / span) * (h - padY * 2),
  }));
  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`).join(" ");
  const baseY = padY + (1 - (0 - minV) / span) * (h - padY * 2);
  const areaPath = `${linePath} L ${coords[coords.length - 1]!.x} ${baseY} L ${coords[0]!.x} ${baseY} Z`;
  const selected = coords.find((c) => c.isSelected) ?? coords[coords.length - 1]!;

  return (
    <CardBox title="Saldo ao longo dos meses" sub="Saldo livre acumulado a partir da data-base" icon={<TrendingUp className="h-4 w-4" />}>
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-slate-400">Mês selecionado: {shortMonthLabel(selected.month)}</span>
          <span className={`tabular-nums text-sm font-semibold ${selected.balance < 0 ? "text-destructive" : selected.balance > 0 ? "text-success" : "text-foreground"}`}>
            {fmtCurrency(selected.balance, { hide, currency, rate })}
          </span>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="h-36 w-full overflow-visible" role="img" aria-label="Evolução do saldo acumulado">
          <defs>
            <linearGradient id="vnBalanceArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <line x1={padX} y1={baseY} x2={w - padX} y2={baseY} stroke="rgba(148,163,184,0.25)" strokeDasharray="4 4" />
          <path d={areaPath} fill="url(#vnBalanceArea)" />
          <path d={linePath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {coords.map((c) => (
            <g key={c.month}>
              <title>{`${shortMonthLabel(c.month)}: ${fmtCurrency(c.balance, { hide, currency, rate })}`}</title>
              <circle
                cx={c.x}
                cy={c.y}
                r={c.isSelected ? 5.5 : 3.5}
                fill={c.balance < 0 ? "#ef4444" : c.isSelected ? "#34d399" : "#0f172a"}
                stroke={c.balance < 0 ? "#fca5a5" : "#10b981"}
                strokeWidth="2"
              />
              <text x={c.x} y={h + 14} textAnchor="middle" fill="#94a3b8" fontSize="10">
                {shortMonthLabel(c.month)}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </CardBox>
  );
}

export function CategoryRankingBars({
  slices,
  selectedCategory,
  onSelectCategory,
  hide,
  currency,
  rate,
}: {
  slices: CategorySlice[];
  selectedCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
  hide: boolean;
  currency: "BRL" | "EUR";
  rate: number;
}) {
  const maxVal = Math.max(1, ...slices.map((s) => s.total));
  return (
    <CardBox title="Gastos por categoria" sub="Ranking com variação vs mês anterior" icon={<BarChart3 className="h-4 w-4" />}>
      {slices.length === 0 ? (
        <Empty icon={<BarChart3 className="h-5 w-5" />} title="Sem gastos registrados">
          O ranking aparece quando houver lançamentos no mês.
        </Empty>
      ) : (
        <div className="space-y-3">
          {slices.map((s) => {
            const pct = Math.round((s.total / maxVal) * 100);
            const diff = s.total - s.prevTotal;
            const deltaPct = s.prevTotal > 0 ? Math.round((diff / s.prevTotal) * 100) : null;
            const deltaCls = Math.abs(diff) < 0.01 ? "text-slate-400" : diff > 0 ? "text-destructive" : "text-success";
            return (
              <button
                key={s.category}
                type="button"
                onClick={() => onSelectCategory(selectedCategory === s.category ? null : s.category)}
                className={`block w-full rounded-xl p-2 text-left ${
                  selectedCategory === s.category ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-muted/40"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className="truncate text-slate-200">{s.category}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className={`text-[11px] ${deltaCls}`}>
                      {Math.abs(diff) < 0.01 ? "0%" : deltaPct !== null ? `${diff > 0 ? "+" : ""}${deltaPct}%` : "novo"}
                    </span>
                    <span className="text-slate-200">{fmtCurrency(s.total, { hide, currency, rate })}</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: s.color }} />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </CardBox>
  );
}
