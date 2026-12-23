import { BarChart3, Sparkles } from "lucide-react";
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
      note: item.prevIsPartial ? "mês anterior parcial" : "base pequena",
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
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Recebido
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Gastos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-300 bg-slate-300/25" />
              Projeção (proj.)
            </span>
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
                    p.isCurrent
                      ? "border-primary/50 bg-primary/10"
                      : p.beforeStart
                        ? "border-border/40 bg-muted/15 opacity-55"
                        : "border-border/70 bg-muted/25"
                  }`}
                >
                  <div className="mb-1.5 min-h-8 text-center leading-tight">
                    {p.beforeStart ? (
                      <span className="text-[10px] text-slate-400">fora da base</span>
                    ) : p.isCurrent || p.isProjected ? (
                      <>
                        <p className="tabular-nums text-[10px] font-medium text-emerald-300">
                          {fmtMoney(p.income, { hide, currency, rate })}
                        </p>
                        <p className="tabular-nums text-[10px] font-medium text-amber-300">
                          {fmtMoney(p.expenses, { hide, currency, rate })}
                        </p>
                      </>
                    ) : (
                      <p className="tabular-nums text-[10px] text-slate-400">
                        {fmtMoney(p.expenses, { hide, currency, rate })}
                      </p>
                    )}
                  </div>

                  <div className="flex h-28 w-full items-end justify-center gap-1.5">
                    <div
                      className={`w-3 rounded-t-md ${
                        p.isProjected
                          ? "border border-dashed border-emerald-300/80 bg-emerald-400/25"
                          : "bg-emerald-400"
                      }`}
                      style={{ height: `${Math.max(p.beforeStart ? 0 : 4, incPct)}%` }}
                    />
                    <div
                      className={`w-3 rounded-t-md ${
                        p.isProjected
                          ? "border border-dashed border-amber-300/80 bg-amber-400/25"
                          : "bg-amber-400"
                      }`}
                      style={{ height: `${Math.max(p.beforeStart ? 0 : 4, expPct)}%` }}
                    />
                  </div>

                  <span className="mt-2 max-w-full truncate text-[11px] tabular-nums text-slate-200">
                    {label}
                  </span>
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
  realizedTotal,
  scopeLabel,
  selectedCategory,
  onSelectCategory,
  hide,
  currency,
  rate,
}: {
  items: CategoryBreakdownItem[];
  reconciledTotal: number;
  realizedTotal: number;
  scopeLabel: string;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
  hide: boolean;
  currency: "BRL" | "EUR";
  rate: number;
}) {
  const sumItems = items.reduce((a, x) => a + x.total, 0);
  const diffFromPaid = Math.round((sumItems - realizedTotal) * 100) / 100;
  const denom = Math.max(reconciledTotal, sumItems, 1);

  const reconciliationNote =
    Math.abs(diffFromPaid) < 0.01
      ? `Soma das categorias bate com Pago/enviado (${fmtMoney(realizedTotal, { hide, currency, rate })})`
      : `Soma das categorias ${fmtMoney(sumItems, { hide, currency, rate })} · Pago/enviado ${fmtMoney(realizedTotal, { hide, currency, rate })} (inclui pendentes/faturas do mês)`;

  return (
    <CardBox
      title="Gastos por categoria"
      sub={`Inclui ${scopeLabel} · ${reconciliationNote}`}
      icon={<Sparkles className="h-4 w-4" />}
      action={
        selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="min-h-10 rounded-lg px-2.5 text-xs text-primary hover:bg-accent"
          >
            Limpar filtro
          </button>
        )
      }
    >
      {items.length === 0 ? (
        <Empty icon={<Sparkles className="h-5 w-5" />} title="Sem gastos no mês">
          As categorias aparecem assim que houver lançamentos.
        </Empty>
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
                className={`block w-full rounded-xl border p-2.5 text-left transition ${
                  isSelected
                    ? "border-primary/60 bg-primary/10"
                    : "border-border/60 bg-muted/20 hover:bg-muted/45"
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-slate-100">{item.category}</span>
                    <span className="tabular-nums text-[11.5px] text-slate-400">{pct}%</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span
                      className={`text-[11.5px] ${
                        delta.isAlert ? "font-medium text-destructive" : "text-slate-300"
                      }`}
                    >
                      {delta.text}
                    </span>
                    <span className="font-semibold text-foreground">
                      {fmtMoney(item.total, { hide, currency, rate })}
                    </span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(2, Math.min(100, (item.total / Math.max(1, items[0]!.total)) * 100))}%`,
                      backgroundColor: item.color,
                    }}
                  />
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