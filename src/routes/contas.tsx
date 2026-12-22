import { createFileRoute } from "@tanstack/react-router";
import { Check, ChevronDown, ChevronRight, Pencil, Percent, Plus, Repeat, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  billDiscountInMonth,
  billEffectiveAmount,
  billInstallmentNum,
  brl,
  CATEGORIES,
  isBillPaid,
  isRecurringBill,
  monthLabel,
  toBrl,
  useVn,
  type Bill,
} from "@/lib/vn-store";

export const Route = createFileRoute("/contas")({
  head: () => ({ meta: [{ title: "Contas — VnFinanças" }] }),
  component: () => <Shell title="Contas"><Page /></Shell>,
});

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "paid">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"due" | "amount_desc" | "desc">("due");
  const [showPaid, setShowPaid] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [discountTarget, setDiscountTarget] = useState<Bill | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const sortedCategories = [...CATEGORIES].sort((a, b) => a.localeCompare(b, "pt-BR"));

  const activeBills = data.bills
    .filter((b) => billInstallmentNum(b, month) > 0)
    .filter((b) => {
      const q = search.trim().toLowerCase();
      if (q && !b.desc.toLowerCase().includes(q) && !b.category.toLowerCase().includes(q)) return false;
      if (categoryFilter !== "all" && b.category !== categoryFilter) return false;
      const paid = isBillPaid(b, month);
      if (statusFilter === "pending" && paid) return false;
      if (statusFilter === "paid" && !paid) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "amount_desc") return billEffectiveAmount(b, month) - billEffectiveAmount(a, month);
      if (sortBy === "desc") return a.desc.localeCompare(b.desc, "pt-BR");
      return (a.due.slice(8, 10) || "99").localeCompare(b.due.slice(8, 10) || "99") || a.desc.localeCompare(b.desc, "pt-BR");
    });

  const pendingBills = activeBills.filter((b) => !isBillPaid(b, month));
  const paidBills = activeBills.filter((b) => isBillPaid(b, month));

  function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const category = String(fd.get("category") || editing.category || "Outros");
    const due = String(fd.get("due") || editing.due || `${month}-10`);
    const recurring = Boolean(fd.get("recurring"));
    const installments = recurring ? 1 : Math.min(120, Math.max(1, Number(fd.get("installments")) || editing.installments || 1));
    if (!desc || !Number.isFinite(rawAmount) || rawAmount <= 0) return;
    actions.update("bills", editing.id, { desc, amount: toBrl(rawAmount), category, due, recurring, installments });
    setEditing(null);
  }

  function handleSaveDiscount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!discountTarget) return;
    const fd = new FormData(e.currentTarget);
    const rawDiscount = Number(fd.get("discount"));
    actions.setBillDiscount(discountTarget.id, month, Number.isFinite(rawDiscount) && rawDiscount > 0 ? toBrl(rawDiscount) : 0);
    setDiscountTarget(null);
  }

  const renderRow = (b: Bill) => {
    const paid = isBillPaid(b, month);
    const effective = billEffectiveAmount(b, month);
    const discount = billDiscountInMonth(b, month);
    const dayStr = b.due.split("-")[2] ? `dia ${Number(b.due.split("-")[2])}` : b.due;
    return (
      <li key={b.id} className={`flex flex-wrap items-center justify-between gap-3 py-3 text-sm ${paid ? "opacity-75" : ""}`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-foreground">{b.desc}</p>
            {isRecurringBill(b) && (
              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[12px] text-slate-200">
                <Repeat className="h-3 w-3" />mensal
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-slate-300">
            {b.category} · {dayStr}
            {discount > 0 && <span className="ml-1.5 text-success">· desconto {brl(discount, hide)}</span>}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="tabular-nums mr-1 font-medium text-foreground">{brl(effective, hide)}</span>
          <button
            type="button"
            onClick={() => actions.toggleBillPaid(b.id, month)}
            className={`min-h-9 rounded-full px-2.5 py-1 text-[12px] font-medium ${
              paid ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
            }`}
          >
            {paid ? <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" />Paga</span> : "Pendente"}
          </button>
          <button
            type="button"
            title="Aplicar desconto no mês"
            aria-label="Aplicar desconto no mês"
            onClick={() => setDiscountTarget(b)}
            className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:bg-accent"
          >
            <Percent className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Editar conta"
            aria-label="Editar conta"
            onClick={() => setEditing(b)}
            className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:bg-accent"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Excluir conta"
            aria-label="Excluir conta"
            onClick={() => actions.remove("bills", b.id)}
            className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:text-destructive"
          >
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
          <h1 className="text-2xl font-semibold">Contas e Assinaturas</h1>
          <p className="text-[13.5px] text-slate-300">Contas de {monthLabel(month)}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("bill")}><Plus className="h-4 w-4" />Nova conta</Btn>
        </div>
      </div>

      <div className="mb-4 grid gap-3 rounded-2xl border border-border bg-card/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar conta..."
            className="vn-input pl-9"
          />
        </label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | "pending" | "paid")} className="vn-input">
          <option value="all">Todos os status</option>
          <option value="pending">Pendentes</option>
          <option value="paid">Pagas</option>
        </select>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="vn-input">
          <option value="all">Todas as categorias</option>
          {sortedCategories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as "due" | "amount_desc" | "desc")} className="vn-input">
          <option value="due">Ordenar: vencimento</option>
          <option value="amount_desc">Ordenar: maior valor</option>
          <option value="desc">Ordenar: A–Z</option>
        </select>
      </div>

      <CardBox title="Pendentes">
        {pendingBills.length === 0 ? <Empty>Nenhuma conta pendente com os filtros atuais.</Empty> : <ul className="divide-y divide-border">{pendingBills.map(renderRow)}</ul>}
      </CardBox>

      <div className="mt-4">
        <CardBox
          title={`Pagas (${paidBills.length})`}
          action={
            <button
              type="button"
              onClick={() => setShowPaid((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[13px] text-slate-200 hover:bg-accent"
            >
              {showPaid ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              {showPaid ? "Recolher" : "Expandir"}
            </button>
          }
        >
          {!showPaid ? (
            <p className="text-[13px] text-slate-300">Seção recolhida por padrão. Clique em Expandir para ver as pagas.</p>
          ) : paidBills.length === 0 ? (
            <Empty>Nenhuma conta paga neste filtro.</Empty>
          ) : (
            <ul className="divide-y divide-border">{paidBills.map(renderRow)}</ul>
          )}
        </CardBox>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar conta">
        {editing && (
          <form onSubmit={handleSaveEdit}>
            <Field label="Descrição"><input name="desc" defaultValue={editing.desc} className="vn-input" required /></Field>
            <Field label="Categoria">
              <select name="category" defaultValue={editing.category} className="vn-input">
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
            <Field label="Vencimento"><input name="due" type="date" defaultValue={editing.due} className="vn-input" required /></Field>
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
                defaultValue={fromBrlInput(billDiscountInMonth(discountTarget, month))}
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