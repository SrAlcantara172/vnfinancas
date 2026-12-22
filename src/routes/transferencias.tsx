import { createFileRoute } from "@tanstack/react-router";
import { Check, ChevronDown, ChevronRight, Pencil, Percent, Plus, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  brl,
  CATEGORIES,
  isTransferDone,
  monthLabel,
  toBrl,
  transferDiscountInMonth,
  transferEffectiveAmount,
  transferInstallmentNum,
  useVn,
  type Transfer,
} from "@/lib/vn-store";

export const Route = createFileRoute("/transferencias")({
  head: () => ({ meta: [{ title: "Transferências — VnFinanças" }] }),
  component: () => <Shell title="Transferências"><Page /></Shell>,
});

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "done">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"due" | "amount_desc" | "person">("due");
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Transfer | null>(null);
  const [discountTarget, setDiscountTarget] = useState<Transfer | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const sortedCategories = [...CATEGORIES].sort((a, b) => a.localeCompare(b, "pt-BR"));

  const list = data.transfers
    .filter((t) => transferInstallmentNum(t, month) > 0)
    .filter((t) => {
      const q = search.trim().toLowerCase();
      const cat = t.category || "Outros";
      if (q && !t.person.toLowerCase().includes(q) && !(t.desc || "").toLowerCase().includes(q) && !cat.toLowerCase().includes(q)) return false;
      if (categoryFilter !== "all" && cat !== categoryFilter) return false;
      const done = isTransferDone(t, month);
      if (statusFilter === "pending" && done) return false;
      if (statusFilter === "done" && !done) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "amount_desc") return transferEffectiveAmount(b, month) - transferEffectiveAmount(a, month);
      if (sortBy === "person") return a.person.localeCompare(b.person, "pt-BR");
      return (a.date.slice(8, 10) || "99").localeCompare(b.date.slice(8, 10) || "99") || a.person.localeCompare(b.person, "pt-BR");
    });

  const pendingList = list.filter((t) => !isTransferDone(t, month));
  const doneList = list.filter((t) => isTransferDone(t, month));

  function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    const person = String(fd.get("person") || "").trim();
    const desc = String(fd.get("desc") || person).trim();
    const rawAmount = Number(fd.get("amount"));
    const category = String(fd.get("category") || editing.category || "Outros");
    const date = String(fd.get("date") || editing.date || `${month}-10`);
    const recurring = Boolean(fd.get("recurring"));
    const installments = recurring ? 1 : Math.min(120, Math.max(1, Number(fd.get("installments")) || editing.installments || 1));
    if (!person || !Number.isFinite(rawAmount) || rawAmount <= 0) return;
    actions.update("transfers", editing.id, { person, desc, amount: toBrl(rawAmount), category, date, recurring, installments });
    setEditing(null);
  }

  function handleSaveDiscount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!discountTarget) return;
    const fd = new FormData(e.currentTarget);
    const rawDiscount = Number(fd.get("discount"));
    actions.setTransferDiscount(discountTarget.id, month, Number.isFinite(rawDiscount) && rawDiscount > 0 ? toBrl(rawDiscount) : 0);
    setDiscountTarget(null);
  }

  const renderRow = (t: Transfer) => {
    const done = isTransferDone(t, month);
    const effective = transferEffectiveAmount(t, month);
    const discount = transferDiscountInMonth(t, month);
    const dayStr = t.date.split("-")[2] ? `dia ${Number(t.date.split("-")[2])}` : t.date;
    return (
      <li key={t.id} className={`flex flex-wrap items-center justify-between gap-3 py-3 text-sm ${done ? "opacity-75" : ""}`}>
        <div className="min-w-0">
          <p className="font-medium text-foreground">{t.desc && t.desc !== t.person ? `${t.desc} · ${t.person}` : t.person}</p>
          <p className="mt-0.5 text-[13px] text-slate-300">
            Para: {t.person} · {t.category || "Outros"} · {dayStr}
            {discount > 0 && <span className="ml-1.5 text-success">· desconto {brl(discount, hide)}</span>}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="tabular-nums mr-1 font-medium text-foreground">{brl(effective, hide)}</span>
          <button
            type="button"
            onClick={() => actions.toggleTransferDone(t.id, month)}
            className={`min-h-9 rounded-full px-2.5 py-1 text-[12px] font-medium ${
              done ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
            }`}
          >
            {done ? <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" />Enviada</span> : "Pendente"}
          </button>
          <button type="button" title="Aplicar desconto no mês" aria-label="Aplicar desconto no mês" onClick={() => setDiscountTarget(t)} className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:bg-accent">
            <Percent className="h-4 w-4" />
          </button>
          <button type="button" title="Editar transferência" aria-label="Editar transferência" onClick={() => setEditing(t)} className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:bg-accent">
            <Pencil className="h-4 w-4" />
          </button>
          <button type="button" title="Excluir transferência" aria-label="Excluir transferência" onClick={() => actions.remove("transfers", t.id)} className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:text-destructive">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </li>
    );
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Transferências</h1>
          <p className="text-[13.5px] text-slate-300">Repasses e transferências de {monthLabel(month)}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("transfer")}><Plus className="h-4 w-4" />Nova transferência</Btn>
        </div>
      </div>

      <div className="mb-4 grid gap-3 rounded-2xl border border-border bg-card/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar pessoa ou descrição..." className="vn-input pl-9" />
        </label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | "pending" | "done")} className="vn-input">
          <option value="all">Todos os status</option>
          <option value="pending">Pendentes</option>
          <option value="done">Enviadas</option>
        </select>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="vn-input">
          <option value="all">Todas as categorias</option>
          {sortedCategories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as "due" | "amount_desc" | "person")} className="vn-input">
          <option value="due">Ordenar: dia de vencimento</option>
          <option value="amount_desc">Ordenar: maior valor</option>
          <option value="person">Ordenar: pessoa (A–Z)</option>
        </select>
      </div>

      <CardBox title="Pendentes">
        {pendingList.length === 0 ? <Empty>Nenhuma transferência pendente.</Empty> : <ul className="divide-y divide-border">{pendingList.map(renderRow)}</ul>}
      </CardBox>

      <div className="mt-4">
        <CardBox
          title={`Enviadas (${doneList.length})`}
          action={
            <button
              type="button"
              onClick={() => setShowDone((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[13px] text-slate-200 hover:bg-accent"
            >
              {showDone ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              {showDone ? "Recolher" : "Expandir"}
            </button>
          }
        >
          {!showDone ? (
            <p className="text-[13px] text-slate-300">Seção recolhida por padrão. Clique em Expandir para ver as enviadas.</p>
          ) : doneList.length === 0 ? (
            <Empty>Nenhuma transferência enviada neste filtro.</Empty>
          ) : (
            <ul className="divide-y divide-border">{doneList.map(renderRow)}</ul>
          )}
        </CardBox>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar transferência">
        {editing && (
          <form onSubmit={handleSaveEdit}>
            <Field label="Pessoa"><input name="person" defaultValue={editing.person} className="vn-input" required /></Field>
            <Field label="Descrição"><input name="desc" defaultValue={editing.desc ?? editing.person} className="vn-input" /></Field>
            <Field label="Categoria">
              <select name="category" defaultValue={editing.category || "Outros"} className="vn-input">
                {sortedCategories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor (${sym})`}>
                <input name="amount" type="number" step="0.01" min="0.01" defaultValue={fromBrlInput(editing.amount)} className="vn-input" required />
              </Field>
              <Field label="Parcelas">
                <input name="installments" type="number" min={1} max={120} defaultValue={editing.installments || 1} className="vn-input" />
              </Field>
            </div>
            <Field label="Vencimento"><input name="date" type="date" defaultValue={editing.date} className="vn-input" required /></Field>
            <label className="mb-4 flex items-center gap-2 text-sm">
              <input type="checkbox" name="recurring" defaultChecked={Boolean(editing.recurring)} className="accent-primary" />
              Repetir todo mês (mensal)
            </label>
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setEditing(null)} className="flex-1">Cancelar</Btn>
              <Btn type="submit" className="flex-1">Salvar</Btn>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!discountTarget} onClose={() => setDiscountTarget(null)} title="Desconto no mês">
        {discountTarget && (
          <form onSubmit={handleSaveDiscount}>
            <Field label={`Desconto (${sym})`}>
              <input
                name="discount"
                type="number"
                step="0.01"
                min="0"
                max={fromBrlInput(discountTarget.amount)}
                defaultValue={fromBrlInput(transferDiscountInMonth(discountTarget, month))}
                className="vn-input"
                required
              />
            </Field>
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setDiscountTarget(null)} className="flex-1">Cancelar</Btn>
              <Btn type="submit" className="flex-1">Aplicar</Btn>
            </div>
          </form>
        )}
      </Modal>

      {f.modal}
    </>
  );
}