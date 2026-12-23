import { PieChart, Sparkles } from "lucide-react";
import { useState } from "react";
import { CardBox, Empty } from "@/components/vn/ui";
import { formatMoney } from "@/lib/format-and-carry";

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

function formatDeltaCompact(
  item: CategoryBreakdownItem,
  opts: { hide: boolean; currency: "BRL" | "EUR"; rate: number },
) {
  const { hide, currency, rate } = opts;
  const diff = Math.round((item.total - item.prevTotal) * 100) / 100;
  if (Math.abs(diff) < 0.01) return "0,00";
  const diffStr = fmtMoney(diff, { hide, currency, rate, showPlus: diff > 0 });
  const minComparable = currency === "EUR" ? 20 : 100;
  if (item.prevIsPartial || item.prevTotal < minComparable) return diffStr;
  const pct = Math.round((diff / item.prevTotal) * 100);
  return `${diffStr} (${pct > 0 ? "+" : ""}${pct}%)`;
}

export function CategoryBarsCard({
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
  const sumItems = items.reduce((acc, x) => acc + x.total, 0);
  const denom = Math.max(reconciledTotal, sumItems, 1);
  const maxBar = Math.max(1, ...items.map((x) => x.total));

  return (
    <CardBox
      title="Gastos por categoria"
      sub={`Inclui ${scopeLabel} · Total ${fmtMoney(reconciledTotal, { hide, currency, rate })}`}
      icon={<Sparkles className="h-4 w-4" />}
      className="h-full"
      action={
        selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="min-h-9 rounded-lg px-2 text-xs text-primary hover:bg-accent"
          >
            Limpar
          </button>
        )
      }
    >
      {items.length === 0 ? (
        <Empty icon={<Sparkles className="h-5 w-5" />} title="Sem gastos no mês">
          As categorias aparecem quando houver lançamentos.
        </Empty>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((item) => {
            const pct = Math.round((item.total / denom) * 100);
            const barPct = Math.max(4, Math.round((item.total / maxBar) * 100));
            const isSelected = selectedCategory === item.category;
            return (
              <li key={item.category}>
                <button
                  type="button"
                  onClick={() => onSelectCategory(isSelected ? null : item.category)}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-[13px] transition ${
                    isSelected ? "bg-primary/15 ring-1 ring-primary/50" : "hover:bg-muted/50"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="w-28 shrink-0 truncate font-medium text-slate-100">
                    {item.category}
                  </span>
                  <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${barPct}%`, backgroundColor: item.color }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right tabular-nums text-[11.5px] text-slate-400">
                    {pct}%
                  </span>
                  <span className="shrink-0 text-right tabular-nums font-semibold text-foreground">
                    {fmtMoney(item.total, { hide, currency, rate })}
                  </span>
                  <span className="hidden shrink-0 tabular-nums text-[11px] text-slate-400 sm:inline">
                    {formatDeltaCompact(item, { hide, currency, rate })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </CardBox>
  );
}

export function WhereMoneyWentDonutCard({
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
  const [hovered, setHovered] = useState<CategoryBreakdownItem | null>(null);
  const sumItems = items.reduce((acc, x) => acc + x.total, 0);
  const denom = Math.max(reconciledTotal, sumItems, 1);

  const activeItem =
    hovered ?? (selectedCategory ? items.find((i) => i.category === selectedCategory) ?? null : null);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <CardBox
      title="Para onde foi o dinheiro"
      sub={`Inclui ${scopeLabel} · Total ${fmtMoney(reconciledTotal, { hide, currency, rate })}`}
      icon={<PieChart className="h-4 w-4" />}
      className="h-full"
      action={
        selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="min-h-9 rounded-lg px-2 text-xs text-primary hover:bg-accent"
          >
            Limpar
          </button>
        )
      }
    >
      {items.length === 0 || sumItems <= 0 ? (
        <Empty icon={<PieChart className="h-5 w-5" />} title="Sem gastos categorizados">
          As fatias aparecem quando houver lançamentos.
        </Empty>
      ) : (
        <div className="flex h-full flex-col justify-between gap-4">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
            <div className="relative h-40 w-40 shrink-0">
              <svg
                viewBox="0 0 140 140"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label="Rosca de gastos por categoria"
                onMouseLeave={() => setHovered(null)}
              >
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="rgba(148,163,184,0.18)"
                  strokeWidth="16"
                />
                {items.map((item) => {
                  const dash = (item.total / denom) * circumference;
                  const dashOffset = -offsetAcc;
                  offsetAcc += dash;
                  const isSelected = selectedCategory === item.category;
                  const isDimmed = selectedCategory && !isSelected;
                  return (
                    <circle
                      key={item.category}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={item.color}
                      strokeWidth={isSelected || hovered?.category === item.category ? 19 : 16}
                      strokeDasharray={`${dash} ${circumference}`}
                      strokeDashoffset={dashOffset}
                      opacity={isDimmed ? 0.3 : 1}
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHovered(item)}
                      onFocus={() => setHovered(item)}
                      onClick={() => {
                        setHovered(item);
                        onSelectCategory(isSelected ? null : item.category);
                      }}
                    />
                  );
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                <span className="text-[10.5px] text-slate-400">
                  {activeItem ? activeItem.category : "Total"}
                </span>
                <span className="tabular-nums text-xs font-semibold text-foreground">
                  {fmtMoney(activeItem ? activeItem.total : reconciledTotal, { hide, currency, rate })}
                </span>
                {activeItem && (
                  <span className="tabular-nums text-[10.5px] text-slate-300">
                    {Math.round((activeItem.total / denom) * 100)}%
                  </span>
                )}
              </div>
            </div>

            <ul className="grid w-full flex-1 grid-cols-1 gap-1.5 sm:grid-cols-2">
              {items.map((item) => {
                const pct = Math.round((item.total / denom) * 100);
                const isSelected = selectedCategory === item.category;
                return (
                  <li key={item.category}>
                    <button
                      type="button"
                      onMouseEnter={() => setHovered(item)}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => {
                        setHovered(item);
                        onSelectCategory(isSelected ? null : item.category);
                      }}
                      className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-xs transition ${
                        isSelected ? "bg-primary/15 ring-1 ring-primary/50" : "hover:bg-muted/60"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate text-slate-200">{item.category}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-slate-300">{pct}%</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-slate-300">
            {activeItem ? (
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-medium text-foreground">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeItem.color }}
                  />
                  {activeItem.category}
                </span>
                <span className="tabular-nums">
                  {fmtMoney(activeItem.total, { hide, currency, rate })} ·{" "}
                  {Math.round((activeItem.total / denom) * 100)}%
                </span>
              </span>
            ) : (
              <span>Passe o mouse ou toque em uma fatia/categoria para ver valor e percentual.</span>
            )}
          </div>
        </div>
      )}
    </CardBox>
  );
}