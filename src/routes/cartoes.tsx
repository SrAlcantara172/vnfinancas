import { createFileRoute } from "@tanstack/react-router";
import { Check, CreditCard, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, CardLimitBar, Empty } from "@/components/vn/ui";
import {
  actions,
  brl,
  CATEGORIES,
  installmentIn,
  invoice,
  isInvoicePaid,
  isMealCard,
  isPurchasePaid,
  mealAvailableInMonth,
  monthLabel,
  usedLimit,
  useVn,
} from "@/lib/vn-store";

export const Route = createFileRoute("/cartoes")({
  head: () => ({ meta: [{ title: "Cartões — VnFinanças" }] }),
  component: () => <Shell title="Cartões"><Page /></Shell>,
});

function Page() {
  const { data, month, hide } = useVn();
  const f = useForm();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"due" | "amount_desc" | "desc">("due");
  const sortedCategories = [...CATEGORIES].sort((a, b) => a.localeCompare(b, "pt-BR"));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Cartões</h1>
          <p className="text-[13.5px] text-slate-300">Faturas, limites e compras de {monthLabel(month)}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("card")}><Plus className="h-4 w-4" />Novo cartão</Btn>
          <Btn variant="ghost" onClick={() => f.open("purchase")}><Plus className="h-4 w-4" />Nova compra</Btn>
        </div>
      </div>

      <div className="mb-4 grid gap-3 rounded-2xl border border-border bg-card/60 p-3 sm:grid-cols-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar compra..." className="vn-input pl-9" />
        </label>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="vn-input">
          <option value="all">Todas as categorias</option>
          {sortedCategories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as "due" | "amount_desc" | "desc")} className="vn-input">
          <option value="due">Ordenar: vencimento/mês</option>
          <option value="amount_desc">Ordenar: maior valor</option>
          <option value="desc">Ordenar: A–Z</option>
        </select>
      </div>

      {data.cards.length === 0 ? (
        <CardBox title="Cartões"><Empty>Nenhum cartão cadastrado.</Empty></CardBox>
      ) : (
        <div className="space-y-4">
          {data.cards.map((c) => {
            const meal = isMealCard(data, c.id);
            const used = usedLimit(data, c.id, month);
            const pct = c.limit > 0 ? Math.round((used / c.limit) * 100) : 0;
            const inv = invoice(data, c.id, month);
            const paid = isInvoicePaid(c, month, data);
            const mealInfo = mealAvailableInMonth(data, c, month);

            const purchases = data.purchases
              .filter((p) => p.cardId === c.id && installmentIn(p, month) > 0)
              .filter((p) => {
                const q = search.trim().toLowerCase();
                if (q && !p.desc.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
                if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
                return true;
              })
              .sort((a, b) => {
                if (sortBy === "amount_desc") return installmentIn(b, month) - installmentIn(a, month);
                if (sortBy === "desc") return a.desc.localeCompare(b.desc, "pt-BR");
                return a.month.localeCompare(b.month) || a.desc.localeCompare(b.desc, "pt-BR");
              });

            return (
              <CardBox
                key={c.id}
                title={c.name}
                sub={meal ? "Vale-refeição" : `Vencimento dia ${c.dueDay} · Fechamento dia ${c.closingDay}`}
                icon={<CreditCard className="h-4 w-4" />}
                action={
                  !meal && (
                    <button
                      type="button"
                      title="Marca a fatura do mês inteiro como paga"
                      onClick={() => actions.toggleInvoicePaid(c.id, month)}
                      className={`min-h-9 rounded-full px-3 py-1 text-[12px] font-medium ${
                        paid ? "bg-success/15 text-success" : "bg-muted text-slate-200 hover:bg-accent"
                      }`}
                    >
                      {paid ? "Fatura paga" : "Marcar fatura paga"}
                    </button>
                  )
                }
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-300">
                  {meal ? (
                    <span>Disponível: <strong className="tabular-nums text-success">{brl(mealInfo.available, hide)}</strong></span>
                  ) : (
                    <span>Fatura atual: <strong className="tabular-nums text-warning">{brl(inv, hide)}</strong></span>
                  )}
                  <button
                    type="button"
                    onClick={() => actions.remove("cards", c.id)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />Remover cartão
                  </button>
                </div>

                {!meal && c.limit > 0 && (
                  <CardLimitBar
                    usedLabel={brl(used, hide)}
                    limitLabel={brl(c.limit, hide)}
                    pct={pct}
                  />
                )}

                {purchases.length === 0 ? (
                  <div className="mt-3"><Empty>Nenhuma compra neste filtro.</Empty></div>
                ) : (
                  <ul className="mt-3 divide-y divide-border">
                    {purchases.map((p) => {
                      const checked = isPurchasePaid(p, month);
                      return (
                        <li key={p.id} className={`flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm ${checked ? "opacity-75" : ""}`}>
                          <div>
                            <p className="font-medium text-foreground">{p.desc}</p>
                            <p className="text-[13px] text-slate-300">{p.category} · ref. {p.month}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums font-medium">{brl(installmentIn(p, month), hide)}</span>
                            <button
                              type="button"
                              title="Confere apenas esta compra (não quita a fatura inteira)"
                              onClick={() => actions.togglePurchasePaid(p.id, month)}
                              className={`min-h-9 rounded-full px-2.5 py-1 text-[12px] font-medium ${
                                checked ? "bg-success/15 text-success" : "bg-muted text-slate-200 hover:bg-accent"
                              }`}
                            >
                              {checked ? <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" />Conferida</span> : "Conferir"}
                            </button>
                            <button type="button" aria-label="Excluir compra" onClick={() => actions.remove("purchases", p.id)} className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardBox>
            );
          })}
        </div>
      )}

      {f.modal}
    </>
  );
}