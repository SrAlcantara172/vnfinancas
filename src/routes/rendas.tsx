import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Repeat, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import { actions, brl, incomeInMonth, isRecurringIncome, monthLabel, toBrl, useVn, type Income } from "@/lib/vn-store";

export const Route = createFileRoute("/rendas")({
  head: () => ({ meta: [{ title: "Rendas — VnFinanças" }] }),
  component: () => <Shell title="Rendas"><Page /></Shell>,
});

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "recurring" | "once">("all");
  const [sortBy, setSortBy] = useState<"due" | "amount_desc" | "desc">("due");
  const [editing, setEditing] = useState<Income | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));

  const incomes = data.incomes
    .filter((i) => incomeInMonth(i, month))
    .filter((i) => {
      const q = search.trim().toLowerCase();
      if (q && !i.desc.toLowerCase().includes(q)) return false;
      const rec = isRecurringIncome(i);
      if (typeFilter === "recurring" && !rec) return false;
      if (typeFilter === "once" && rec) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "amount_desc") return b.amount - a.amount;
      if (sortBy === "desc") return a.desc.localeCompare(b.desc, "pt-BR");
      return a.month.localeCompare(b.month) || a.desc.localeCompare(b.desc, "pt-BR");
    });

  function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const targetMonth = String(fd.get("month") || editing.month || month);
    const recurring = Boolean(fd.get("recurring"));
    if (!desc || !Number.isFinite(rawAmount) || rawAmount <= 0) return;
    actions.update("incomes", editing.id, { desc, amount: toBrl(rawAmount), month: targetMonth, recurring });
    setEditing(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Rendas</h1>
          <p className="text-[13.5px] text-slate-300">Entradas de {monthLabel(month)}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("income")}><Plus className="h-4 w-4" />Nova renda</Btn>
        </div>
      </div>

      <div className="mb-4 grid gap-3 rounded-2xl border border-border bg-card/60 p-3 sm:grid-cols-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar renda..." className="vn-input pl-9" />
        </label>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as "all" | "recurring" | "once")} className="vn-input">
          <option value="all">Todos os tipos</option>
          <option value="recurring">Recorrentes</option>
          <option value="once">Avulsas</option>
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as "due" | "amount_desc" | "desc")} className="vn-input">
          <option value="due">Ordenar: referência</option>
          <option value="amount_desc">Ordenar: maior valor</option>
          <option value="desc">Ordenar: A–Z</option>
        </select>
      </div>

      <CardBox title="Entradas do mês">
        {incomes.length === 0 ? (
          <Empty>Nenhuma renda encontrada com os filtros atuais.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {incomes.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{i.desc}</p>
                    {isRecurringIncome(i) && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[12px] text-slate-200">
                        <Repeat className="h-3 w-3" />mensal
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13px] text-slate-300">Referência: {monthLabel(i.month)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums mr-1 font-medium text-success">{brl(i.amount, hide)}</span>
                  <button type="button" title="Editar renda" aria-label="Editar renda" onClick={() => setEditing(i)} className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:bg-accent">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" title="Excluir renda" aria-label="Excluir renda" onClick={() => actions.remove("incomes", i.id)} className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBox>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar renda">
        {editing && (
          <form onSubmit={handleSaveEdit}>
            <Field label="Descrição"><input name="desc" defaultValue={editing.desc} className="vn-input" required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor (${sym})`}>
                <input name="amount" type="number" step="0.01" min="0.01" defaultValue={fromBrlInput(editing.amount)} className="vn-input" required />
              </Field>
              <Field label="Mês"><input name="month" type="month" defaultValue={editing.month} className="vn-input" required /></Field>
            </div>
            <label className="mb-4 flex items-center gap-2 text-sm">
              <input type="checkbox" name="recurring" defaultChecked={isRecurringIncome(editing)} className="accent-primary" />
              Repetir todo mês (mensal)
            </label>
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setEditing(null)} className="flex-1">Cancelar</Btn>
              <Btn type="submit" className="flex-1">Salvar</Btn>
            </div>
          </form>
        )}
      </Modal>

      {f.modal}
    </>
  );
}