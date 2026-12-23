import { BarChart3, PieChart } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CardBox, Empty } from "@/components/vn/ui";
import { formatMoney } from "@/lib/format-and-carry";

export const CATEGORY_PALETTE: Record<string, string> = {
  Mercado: "#10b981",
  Moradia: "#38bdf8",
  Alimentação: "#34d399",
  Transporte: "#f59e0b",
  Saúde: "#fb7185",
  Educação: "#a78bfa",
  Lazer: "#2dd4bf",
  Assinaturas: "#60a5fa",
  Compras: "#f472b6",
  Pets: "#fb923c",
  Presentes: "#e879f9",
  "Impostos/Taxas": "#eab308",
  Trabalho: "#6366f1",
  "Família/Ajuda": "#14b8a6",
  Empréstimo: "#f97316",
  Outros: "#94a3b8",
};

const FALLBACK_COLORS = [
  "#10b981",
  "#38bdf8",
  "#f59e0b",
  "#fb7185",
  "#a78bfa",
  "#2dd4bf",
  "#f472b6",
  "#fb923c",
  "#94a3b8",
];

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

function formatDeltaColumns(
  item: CategoryBreakdownItem,
  opts: { hide: boolean; currency: "BRL" | "EUR"; rate: number },
) {
  const { hide, currency, rate } = opts;
  const diff = Math.round((item.total - item.prevTotal) * 100) / 100;
  if (Math.abs(diff) < 0.01) {
    return { diffText: "0,00", pctText: "—" };
  }
  const diffText = fmtMoney(diff, { hide, currency, rate, showPlus: diff > 0 });
  const minComparable = currency === "EUR" ? 20 : 100;
  if (item.prevIsPartial || item.prevTotal < minComparable) {
    return { diffText, pctText: "—" };
  }
  const pct = Math.round((diff / item.prevTotal) * 100);
  return { diffText, pctText: `${pct > 0 ? "+" : ""}${pct}%` };
}

export function CategoryBreakdownCard({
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
  const [mode, setMode] = useState<"bars" | "donut">("bars");
  const [hovered, setHovered] = useState<{
    item: CategoryBreakdownItem;
    x: number;
    y: number;
  } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onDocPointerDown(e: PointerEvent) {
      if (!cardRef.current?.contains(e.target as Node)) setHovered(null);
    }
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, []);

  const sumItems = items.reduce((acc, x) => acc + x.total, 0);
  const denom = Math.max(reconciledTotal, sumItems, 1);
  const maxBar = Math.max(1, ...items.map((x) => x.total));

  const activeItem =
    hovered?.item ??
    (selectedCategory ? items.find((i) => i.category === selectedCategory) ?? null : null);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  function placeTooltip(e: { clientX: number; clientY: number }, item: CategoryBreakdownItem) {
    const rect = cardRef.current?.getBoundingClientRect();
    const pad = 12;
    const tipW = 216;
    const tipH = 64;
    const relX = rect ? e.clientX - rect.left : e.clientX;
    const relY = rect ? e.clientY - rect.top : e.clientY;
    const maxX = rect ? Math.max(pad, rect.width - tipW - pad) : window.innerWidth - tipW - pad;
    const maxY = rect ? Math.max(pad, rect.height - tipH - pad) : window.innerHeight - tipH - pad;
    const x = Math.min(maxX, Math.max(pad, relX - tipW / 2));
    const y = Math.min(maxY, Math.max(pad, relY - tipH - 10));
    setHovered({ item, x, y });
  }

  return (
    <div ref={cardRef} className="relative h-fit self-start overflow-x-clip">
      <CardBox
        title="Gastos por categoria"
        sub={`Inclui ${scopeLabel}`}
        icon={mode === "bars" ? <BarChart3 className="h-4 w-4" /> : <PieChart className="h-4 w-4" />}
        className="h-fit"
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedCategory && (
              <button
                type="button"
                onClick={() => onSelectCategory(null)}
                className="min-h-11 rounded-lg px-2.5 text-xs font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Limpar
              </button>
            )}
            <div
              role="group"
              aria-label="Alternar visualização de gastos por categoria"
              className="inline-flex rounded-xl border border-border bg-muted/60 p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setMode("bars");
                  setHovered(null);
                }}
                aria-pressed={mode === "bars"}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-[10px] px-3 text-xs font-medium transition ${
                  mode === "bars"
                    ? "bg-primary text-primary-foreground"
                    : "text-slate-300 hover:text-foreground"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Barras
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("donut");
                  setHovered(null);
                }}
                aria-pressed={mode === "donut"}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-[10px] px-3 text-xs font-medium transition ${
                  mode === "donut"
                    ? "bg-primary text-primary-foreground"
                    : "text-slate-300 hover:text-foreground"
                }`}
              >
                <PieChart className="h-3.5 w-3.5" />
                Rosca
              </button>
            </div>
          </div>
        }
      >
        {items.length === 0 || sumItems <= 0 ? (
          <Empty icon={<BarChart3 className="h-5 w-5" />} title="Sem gastos no período">
            As categorias aparecem quando houver lançamentos.
          </Empty>
        ) : mode === "bars" ? (
          <ul className="divide-y divide-border/60">
            {items.map((item) => {
              const pct = Math.round((item.total / denom) * 100);
              const barPct = Math.max(4, Math.round((item.total / maxBar) * 100));
              const delta = formatDeltaColumns(item, { hide, currency, rate });
              const isSelected = selectedCategory === item.category;
              return (
                <li key={item.category}>
                  <button
                    type="button"
                    title={`${item.category} — ${fmtMoney(item.total, { hide, currency, rate })} (${pct}%)`}
                    onClick={() => onSelectCategory(isSelected ? null : item.category)}
                    className={`grid min-h-11 w-full grid-cols-[0.625rem_minmax(0,1fr)_3.25rem_6.25rem] items-center gap-2 rounded-xl px-2 py-2 text-left text-[13px] transition sm:grid-cols-[0.625rem_7.5rem_minmax(0,1fr)_3.25rem_6.25rem_5rem] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      isSelected ? "bg-primary/15 ring-1 ring-primary/50" : "hover:bg-muted/50"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-slate-100">{item.category}</span>
                    <div className="hidden h-2 min-w-0 overflow-hidden rounded-full bg-muted sm:block">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${barPct}%`, backgroundColor: item.color }}
                      />
                    </div>
                    <span className="text-right tabular-nums text-[11.5px] text-slate-400">
                      {pct}%
                    </span>
                    <span className="text-right tabular-nums font-semibold text-foreground">
                      {fmtMoney(item.total, { hide, currency, rate })}
                    </span>
                    <span className="hidden text-right tabular-nums text-[11px] text-slate-400 sm:block">
                      {delta.diffText}
                      {delta.pctText !== "—" ? ` ${delta.pctText}` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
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
                    const isHovered = hovered?.item.category === item.category;
                    const isDimmed = selectedCategory && !isSelected;
                    return (
                      <circle
                        key={item.category}
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="none"
                        stroke={item.color}
                        strokeWidth={isSelected || isHovered ? 19 : 16}
                        strokeDasharray={`${dash} ${circumference}`}
                        strokeDashoffset={dashOffset}
                        opacity={isDimmed ? 0.3 : 1}
                        className="cursor-pointer transition-all"
                        onMouseMove={(e) => placeTooltip(e, item)}
                        onClick={(e) => {
                          placeTooltip(e, item);
                          onSelectCategory(isSelected ? null : item.category);
                        }}
                      />
                    );
                  })}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                  <span className="max-w-[92px] truncate text-[10.5px] text-slate-400">
                    {activeItem ? activeItem.category : "Base"}
                  </span>
                  <span className="tabular-nums text-xs font-semibold text-foreground">
                    {fmtMoney(activeItem ? activeItem.total : reconciledTotal, {
                      hide,
                      currency,
                      rate,
                    })}
                  </span>
                </div>
              </div>

              <ul className="w-full min-w-0 flex-1 divide-y divide-border/60">
                {items.map((item) => {
                  const pct = Math.round((item.total / denom) * 100);
                  const delta = formatDeltaColumns(item, { hide, currency, rate });
                  const isSelected = selectedCategory === item.category;
                  return (
                    <li key={item.category}>
                      <button
                        type="button"
                        title={item.category}
                        onClick={() => onSelectCategory(isSelected ? null : item.category)}
                        className={`grid min-h-11 w-full grid-cols-[0.625rem_minmax(0,1fr)_3rem_5.75rem_4.25rem] items-center gap-2 rounded-xl px-2 text-left text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                          isSelected
                            ? "bg-primary/15 ring-1 ring-primary/50"
                            : "hover:bg-muted/60"
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate text-slate-200">{item.category}</span>
                        <span className="text-right tabular-nums text-slate-400">{pct}%</span>
                        <span className="text-right tabular-nums font-medium text-foreground">
                          {fmtMoney(item.total, { hide, currency, rate })}
                        </span>
                        <span className="text-right tabular-nums text-[11px] text-slate-400">
                          {delta.pctText}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2.5 text-xs leading-relaxed text-slate-300">
              {activeItem ? (
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-2 font-medium text-foreground">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: activeItem.color }}
                    />
                    <span className="truncate">{activeItem.category}</span>
                  </span>
                  <span className="tabular-nums">
                    {fmtMoney(activeItem.total, { hide, currency, rate })} ·{" "}
                    {Math.round((activeItem.total / denom) * 100)}%
                  </span>
                </span>
              ) : (
                <span>Passe o mouse ou toque numa fatia para ver valor e percentual.</span>
              )}
            </div>
          </div>
        )}

        {hovered && mode === "donut" && (
          <div
            role="tooltip"
            style={{ left: `${hovered.x}px`, top: `${hovered.y}px` }}
            className="pointer-events-none z-40 w-[216px] rounded-xl border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
          >
            <div className="flex items-center gap-2 font-medium">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: hovered.item.color }}
              />
              <span className="truncate">{hovered.item.category}</span>
            </div>
            <div className="mt-1 flex items-center justify-between tabular-nums text-slate-300">
              <span>{fmtMoney(hovered.item.total, { hide, currency, rate })}</span>
              <span>{Math.round((hovered.item.total / denom) * 100)}%</span>
            </div>
          </div>
        )}
      </CardBox>
    </div>
  );
}