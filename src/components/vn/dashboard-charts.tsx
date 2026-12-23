import { BarChart3, Sparkles, TrendingUp } from "lucide-react";
import { CardBox, Empty } from "@/components/vn/ui";
import { formatMoney } from "@/lib/format-and-carry";
import { shortMonthLabel } from "@/lib/vn-store";

export const CATEGORY_PALETTE: Record<string, string> = {
  Moradia: "#38bdf8",
  Alimentação: "#10b981",
  Transporte: "#f59e0b",
  Saúde: "#fb7185",
  Educação: "#a78bfa",
  Lazer: "#2dd4bf",
  Assinaturas: "#60a5fa",
  Outros: "#94a3b8",
};
const FALLBACK_COLORS = ["#38bdf8", "#10b981", "#f59e0b", "#fb7185", "#a78bfa", "#2dd4bf", "#94a3b8"];

export function categoryColor(category: string, index = 0): string {
  return CATEGORY_PALETTE[category] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]!;
}

export interface SixMonthBarPoint {
  month: string;
  income: number;
  expenses: number;
  isCurrent: boolean;
  isProjected: boolean;
  beforeStart: boolean;
}
export interface CategoryBreakdownItem {
  category: string;
  total: number;
  prevTotal: number;
  prevIsPartial: boolean;
  color: string;
}
export interface BalanceSeriesPoint {
  month: string;
  balance: number;
  isSelected: boolean;
  beforeStart: boolean;
}

function fmtMoney(
  v: number,
  opts: { hide: boolean; currency: "BRL" | "EUR"; rate: number; showPlus?: boolean },
) {
  return formatMoney(v, {
    hide: opts.hide,
    currency: opts.currency,
    rate: opts.rate,
    showPlus: Boolean(opts.showPlus),
  });
}

function formatCategoryDelta(
  item: CategoryBreakdownItem,
  opts: { hide: boolean; currency: "BRL" | "EUR"; rate: number },
) {
  const { hide, currency, rate } = opts;
  const diff = Math.round((item.total - item.prevTotal) * 100) / 100;
  if (Math.abs(diff) < 0.01) {
    return { text: "0,00 vs ant.", note: null as string | null, isAlert: false };
  }
  const diffStr = fmtMoney(diff, { hide, currency, rate, showPlus: diff > 0 });
  const isAlert = diff > 0 && item.prevTotal > 0 && diff / item.prevTotal >= 0.25;
  const minComparable = currency === "EUR" ? 20 : 100;
  if (item.prevIsPartial || item.prevTotal < minComparable) {
    return {
      text: `${diffStr} vs ant.`,
      note: item.prevTotal > 0 ? "mês anterior parcial" : "base pequena",
      isAlert: false,
    };
  }
  const pct = Math.round((diff / item.prevTotal) * 100);
  return {
    text: `${diffStr} (${pct > 0 ? "+" : ""}${pct}%)`,
    note: null as string | null,
    isAlert,
  };
}

export function IncomeVsExpensesChart({
  points,
  scopeLabel,
  reconciledTotal,
  hide,
  currency,
  rate,
}: {
  points: SixMonthBarPoint[];
  scopeLabel: string;
  reconciledTotal: number;
  hide: boolean;
  currency: "BRL" | "EUR";
  rate: number;
}) {
  const activePoints = points.filter((p) => !p.beforeStart);
  const hasAny = activePoints.some((p) => p.income > 0 || p.expenses > 0);
  const maxVal = Math.max(1, ...activePoints.map((p) => Math.max(p.income, p.expenses)));

  return (
    <CardBox
      title="Recebido × Gastos"
      sub={`Inclui ${scopeLabel} · Total do mês: ${fmtMoney(reconciledTotal, { hide, currency, rate })}`}
      icon={<BarChart3 className="h-4 w-4" />}
    >
      {!hasAny ? (
        <Empty icon={<BarChart3 className="h-5 w-5" />} title="Sem dados a partir da data-base">
          Meses anteriores à data-base não entram no comparativo.
        </Empty>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-slate-300">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Recebido</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Gastos</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-300 bg-slate-300/25" /> Projeção (proj.)</span>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3 lg:grid-cols-6">
            {points.map((p) => {
              const incPct = p.beforeStart ? 0 : Math.round((p.income / maxVal) * 100);
              const expPct = p.beforeStart ? 0 : Math.round((p.expenses / maxVal) * 100);
              const label = `${shortMonthLabel(p.month)}${p.isProjected ? " (proj.)" : ""}`;
              return (
                <div
                  key={p.month}
                  className={`flex flex-col items-center rounded-xl border p-2 ${
                    p.isCurrent ? "border-primary/50 bg-primary/10" : p.beforeStart ? "border-border/40 bg-muted/15 opacity-55" : "border-border/70 bg-muted/25"
                  }`}
                >
                  <div className="mb-1.5 min-h-8 text-center leading-tight">
                    {p.beforeStart ? (
                      <span className="text-[10px] text-slate-400">fora da base</span>
                    ) : p.isCurrent || p.isProjected ? (
                      <>
                        <p className="tabular-nums text-[10px] font-medium text-emerald-300">{fmtMoney(p.income, { hide, currency, rate })}</p>
                        <p className="tabular-nums text-[10px] font-medium text-amber-300">{fmtMoney(p.expenses, { hide, currency, rate })}</p>
                      </>
                    ) : (
                      <p className="tabular-nums text-[10px] text-slate-400">{fmtMoney(p.expenses, { hide, currency, rate })}</p>
                    )}
                  </div>
                  <div className="flex h-28 w-full items-end justify-center gap-1.5">
                    <div className={`w-3 rounded-t-md ${p.isProjected ? "border border-dashed border-emerald-300/80 bg-emerald-400/25" : "bg-emerald-400"}`} style={{ height: `${Math.max(p.beforeStart ? 0 : 4, incPct)}%` }} />
                    <div className={`w-3 rounded-t-md ${p.isProjected ? "border border-dashed border-amber-300/80 bg-amber-400/25" : "bg-amber-400"}`} style={{ height: `${Math.max(p.beforeStart ? 0 : 4, expPct)}%` }} />
                  </div>
                  <span className="mt-2 max-w-full truncate text-[11px] tabular-nums text-slate-200">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </CardBox>
  );
}

export function CategoryExpensesCard({
  items,
  reconciledTotal,
  scopeLabel,
  selectedCategory,
  onSelectCategory,
  hide,
  currency,
  rate,
}: {
  items: CategoryBreakdownItem[];
  reconciledTotal: number;
  scopeLabel: string;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
  hide: boolean;
  currency: "BRL" | "EUR";
  rate: number;
}) {
  const denom = Math.max(reconciledTotal, items.reduce((a, x) => a + x.total, 0), 1);
  return (
    <CardBox
      title="Gastos por categoria"
      sub={`Inclui ${scopeLabel} · Total ${fmtMoney(reconciledTotal, { hide, currency, rate })}`}
      icon={<Sparkles className="h-4 w-4" />}
      action={selectedCategory && <button type="button" onClick={() => onSelectCategory(null)} className="min-h-10 rounded-lg px-2.5 text-xs text-primary hover:bg-accent">Limpar filtro</button>}
    >
      {items.length === 0 ? (
        <Empty icon={<Sparkles className="h-5 w-5" />} title="Sem gastos no mês">As categorias aparecem assim que houver lançamentos.</Empty>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = Math.round((item.total / denom) * 100);
            const delta = formatCategoryDelta(item, { hide, currency, rate });
            const isSelected = selectedCategory === item.category;
            return (
              <button
                key={item.category}
                type="button"
                onClick={() => onSelectCategory(isSelected ? null : item.category)}
                className={`block w-full rounded-xl border p-2.5 text-left transition ${isSelected ? "border-primary/60 bg-primary/10" : "border-border/60 bg-muted/20 hover:bg-muted/45"}`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="truncate font-medium text-slate-100">{item.category}</span>
                    <span className="tabular-nums text-[11.5px] text-slate-400">{pct}%</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span className={`text-[11.5px] ${delta.isAlert ? "font-medium text-destructive" : "text-slate-300"}`}>{delta.text}</span>
                    <span className="font-semibold text-foreground">{fmtMoney(item.total, { hide, currency, rate })}</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, (item.total / Math.max(1, items[0]!.total)) * 100))}%`, backgroundColor: item.color }} />
                </div>
                {delta.note && <p className="mt-1 text-[11px] text-slate-400">{delta.note}</p>}
              </button>
            );
          })}
        </div>
      )}
    </CardBox>
  );
}

export function BalanceOverTimeCard({
  points,
  scopeLabel,
  hide,
  currency,
  rate,
}: {
  points: BalanceSeriesPoint[];
  scopeLabel: string;
  hide: boolean;
  currency: "BRL" | "EUR";
  rate: number;
}) {
  const valid = points.filter((p) => !p.beforeStart);
  const current = valid[valid.length - 1] ?? points[points.length - 1];
  const prev = valid.length >= 2 ? valid[valid.length - 2] : undefined;
  const diff = current && prev ? Math.round((current.balance - prev.balance) * 100) / 100 : 0;

  if (valid.length < 4) {
    return (
      <CardBox title="Saldo ao longo dos meses" sub={`Inclui ${scopeLabel} · Card compacto (${valid.length}/4 meses na base)`} icon={<TrendingUp className="h-4 w-4" />}>
        <div className="flex flex-wrap items-baseline justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 p-3.5">
          <div>
            <p className="text-xs text-slate-400">Saldo acumulado atual</p>
            <p className={`mt-1 tabular-nums text-xl font-semibold ${(current?.balance ?? 0) < 0 ? "text-destructive" : (current?.balance ?? 0) > 0 ? "text-success" : "text-foreground"}`}>
              {fmtMoney(current?.balance ?? 0, { hide, currency, rate })}
            </p>
          </div>
          {prev && (
            <div className="text-right">
              <p className="text-xs text-slate-400">vs {shortMonthLabel(prev.month)}</p>
              <p className={`mt-1 tabular-nums text-sm font-medium ${diff < 0 ? "text-destructive" : diff > 0 ? "text-success" : "text-slate-300"}`}>
                {fmtMoney(diff, { hide, currency, rate, showPlus: diff > 0 })}
              </p>
            </div>
          )}
        </div>
      </CardBox>
    );
  }

  const w = 460; const h = 136; const padX = 24; const padY = 18;
  const minV = Math.min(0, ...valid.map((p) => p.balance));
  const maxV = Math.max(1, ...valid.map((p) => p.balance));
  const span = Math.max(1, maxV - minV);
  const coords = valid.map((p, idx) => ({
    ...p,
    x: padX + (idx / (valid.length - 1)) * (w - padX * 2),
    y: padY + (1 - (p.balance - minV) / span) * (h - padY * 2),
  }));
  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`).join(" ");
  const baseY = padY + (1 - (0 - minV) / span) * (h - padY * 2);
  const areaPath = `${linePath} L ${coords[coords.length - 1]!.x} ${baseY} L ${coords[0]!.x} ${baseY} Z`;
  const selected = coords.find((c) => c.isSelected) ?? coords[coords.length - 1]!;

  return (
    <CardBox title="Saldo ao longo dos meses" sub={`Inclui ${scopeLabel} · Selecionado: ${fmtMoney(selected.balance, { hide, currency, rate })}`} icon={<TrendingUp className="h-4 w-4" />}>
      <svg viewBox={`0 0 ${w} ${h + 20}`} className="h-40 w-full overflow-visible" role="img" aria-label="Evolução do saldo acumulado">
        <defs><linearGradient id="vnBalanceArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity="0.32" /><stop offset="100%" stopColor="#10b981" stopOpacity="0.02" /></linearGradient></defs>
        <line x1={padX} y1={baseY} x2={w - padX} y2={baseY} stroke="rgba(148,163,184,0.28)" strokeDasharray="4 4" />
        <path d={areaPath} fill="url(#vnBalanceArea)" />
        <path d={linePath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c) => (
          <g key={c.month}>
            <circle cx={c.x} cy={c.y} r={c.isSelected ? 5.5 : 3.5} fill={c.balance < 0 ? "#ef4444" : c.isSelected ? "#34d399" : "#0f172a"} stroke={c.balance < 0 ? "#fca5a5" : "#10b981"} strokeWidth="2" />
            <text x={c.x} y={h + 14} textAnchor="middle" fill="#cbd5e1" fontSize="10.5">{shortMonthLabel(c.month)}</text>
          </g>
        ))}
      </svg>
    </CardBox>
  );
}
