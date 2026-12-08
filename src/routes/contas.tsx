import { createFileRoute } from "@tanstack/react-router";
import { BadgePercent, Check, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Shell, MonthBar, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  billDiscountInMonth,
  billEffectiveAmount,
  billEndMonth,
  billInstallmentNum,
  billRemainingAmount,
  billTotalDiscounts,
  brl,
  CATEGORIES,
  isBillPaid,
  isRecurringBill,
  shortMonthLabel,
  summary,
  toBrl,
  useVn,
  type Bill,
} from "@/lib/vn-store";

export const Route = createFileRoute("/contas")({
  head: () => ({
    meta: [
      { title: "Contas do mês — VnFinanças" },
      { name: "description", content: "Contas pagas e pendentes do mês." },
      { property: "og:title", content: "Contas do mês — VnFinanças" },
      { property: "og:description", content: "Contas pagas e pendentes do mês." },
    ],
  }),
  component: () => <Shell title="Contas do mês"><Page /></Shell>,
});

export function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const [editing, setEditing] = useState<Bill | null>(null);
  const [editRecurring, setEditRecurring] = useState(false);
  const [editCategory, setEditCategory] = useState<string>(CATEGORIES[0] ?? "Moradia");
  const [discounting, setDiscounting] = useState<Bill | null>(null);
  const [discountMode, setDiscountMode] = useState<"paid" | "discount">("paid");
  const [discountInput, setDiscountInput] = useState<string>("");
  const sym = currency === "EUR" ? "€" : "R$";

  const s = summary(data, month);

  const fromBrlInput = (v: number) =>
    Number((currency === "EUR" ? v / rate : v).toFixed(2));

  const list = data.bills
    .filter((b) => billInstallmentNum(b, month) > 0)
    .sort((a, b) => a.due.slice(8, 10).localeCompare(b.due.slice(8, 10)) || a.desc.localeCompare(b.desc));
  const pend = list.filter((b) => !isBillPaid(b, month)).reduce((acc, b) => acc + billEffectiveAmount(b, month), 0);

  function openEdit(item: Bill) {
    setEditing(item);
    setEditRecurring(isRecurringBill(item));
    setEditCategory(item.category || CATEGORIES[0] || "Outros");
  }

  function openDiscountModal(item: Bill) {
    const existingDiscount = billDiscountInMonth(item, month);
    setDiscounting(item);
    setDiscountMode("paid");
    if (existingDiscount > 0) {
      const paidVal = Math.max(0, item.amount - existingDiscount);
      setDiscountInput(String(fromBrlInput(paidVal)));
    } else {
      setDiscountInput("");
    }
  }

  function switchDiscountMode(nextMode: "paid" | "discount") {
    if (!discounting || nextMode === discountMode) return;
    const parsed = Number(discountInput.replace(",", "."));
    if (Number.isFinite(parsed) && parsed >= 0) {
      const baseDisplay = fromBrlInput(discounting.amount);
      const converted = Math.max(0, Number((baseDisplay - parsed).toFixed(2)));
      setDiscountInput(converted > 0 ? String(converted) : "");
    } else {
      setDiscountInput("");
    }
    setDiscountMode(nextMode);
  }

  function saveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    if (!desc || !Number.isFinite(rawAmount) || rawAmount <= 0) return;

    const category = String(fd.get("category") || editCategory || "Outros");
    const dueDate = String(fd.get("due") || editing.due || `${month}-10`).trim();
    const installments = editRecurring
      ? 1
      : Math.min(120, Math.max(1, Number(fd.get("installments")) || editing.installments || 1));

    actions.update("bills", editing.id, {
      desc,
      amount: toBrl(rawAmount),
      category,
      due: dueDate,
      recurring: editRecurring,
      installments,
    });
    setEditing(null);
  }

  function computeDiscountPreview(bill: Bill) {
    const parsed = Number(discountInput.replace(",", "."));
    if (!discountInput.trim() || !Number.isFinite(parsed) || parsed < 0) {
      return { discountBrl: 0, finalPaidBrl: bill.amount };
    }
    const inputBrl = toBrl(parsed);
    if (discountMode === "paid") {
      const clampedPaid = Math.max(0, Math.min(bill.amount, inputBrl));
      const discountBrl = Math.max(0, Math.round((bill.amount - clampedPaid) * 100) / 100);
      return { discountBrl, finalPaidBrl: clampedPaid };
    }
    const discountBrl = Math.max(0, Math.min(bill.amount, inputBrl));
    const finalPaidBrl = Math.max(0, Math.round((bill.amount - discountBrl) * 100) / 100);
    return { discountBrl, finalPaidBrl };
  }

  function saveDiscount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!discounting) return;
    const { discountBrl } = computeDiscountPreview(discounting);
    actions.setBillDiscount(discounting.id, month, discountBrl);
    setDiscounting(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Contas do mês</h1>
        <MonthBar />
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="vn-card vn-card-glow-blue rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-muted-foreground">Deveria ter em conta agora</p>
          <p className={`tabular-nums mt-1 text-xl font-semibold ${s.expectedInAccount < 0 ? "text-destructive" : "text-primary"}`}>
            {brl(s.expectedInAccount, hide)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Renda ({brl(s.income, hide)}) − já pago ({brl(s.paidOutTotal, hide)})
          </p>
        </div>
        <div className="vn-card vn-card-glow rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-muted-foreground">Contas já pagas no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-success">{brl(s.billsPaid, hide)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Total já baixado: {brl(s.paidOutTotal, hide)}
          </p>
        </div>
        <div className="vn-card vn-card-glow rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-muted-foreground">Ainda falta pagar no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-warning">{brl(s.pendingTotal, hide)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Contas {brl(pend, hide)} + Cartões {brl(s.cardsPending, hide)}
          </p>
        </div>
      </div>

      <CardBox
        title="Contas, assinaturas e empréstimos"
        sub={<span className="tabular-nums">Pendente: {brl(pend, hide)}</span>}
        className="vn-card-glow"
        action={<Btn onClick={() => f.open("bill")}><Plus className="h-4 w-4" />Adicionar</Btn>}
      >
        {list.length === 0 ? (
          <Empty>Nenhuma conta neste mês.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {list.map((b) => {
              const isSub = isRecurringBill(b);
              const count = !isSub && b.installments && b.installments > 1 ? b.installments : 1;
              const currentNum = billInstallmentNum(b, month);
              const dueDay = b.due.slice(8, 10) || "10";
              const endYm = billEndMonth(b);
              const endLabel = endYm ? shortMonthLabel(endYm) : null;
              const paid = isBillPaid(b, month);
              const monthDiscount = billDiscountInMonth(b, month);
              const effectiveAmt = billEffectiveAmount(b, month);
              const totalSaved = billTotalDiscounts(b);
              const remainingAmt = billRemainingAmount(b, month);

              return (
                <li
                  key={b.id}
                  className={`flex flex-col gap-2 py-3 transition-all duration-200 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3 ${
                    paid ? "rounded-lg bg-success/5 px-2.5" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm">
                      <span className={`truncate transition-all duration-200 ${paid ? "text-muted-foreground line-through" : ""}`}>
                        {b.desc}
                      </span>
                      {isSub ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          <Repeat className="h-2.5 w-2.5" />mensal
                        </span>
                      ) : count > 1 && (
                        <span className="tabular-nums rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {currentNum}/{count} · acaba em {endLabel}
                        </span>
                      )}
                      {monthDiscount > 0 && (
                        <span className="tabular-nums rounded bg-success/15 px-1.5 py-0.5 text-[11px] font-medium text-success">
                          -{brl(monthDiscount, hide)} no mês
                        </span>
                      )}
                    </p>
                    <p className="tabular-nums text-xs text-muted-foreground">
                      {b.category} · dia {dueDay}
                      {!isSub && count > 1
                        ? ` · restante ${brl(remainingAmt, hide)} (de ${brl(b.amount * count, hide)})`
                        : !isSub
                          ? ` · vence ${b.due.split("-").reverse().join("/")}`
                          : ""}
                      {totalSaved > 0 ? ` · economizado ${brl(totalSaved, hide)}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2.5 sm:justify-end">
                    <div className="text-right">
                      <span className={`tabular-nums text-sm font-medium transition-colors duration-200 ${paid ? "text-success" : ""}`}>
                        {brl(effectiveAmt, hide)}
                      </span>
                      {monthDiscount > 0 && (
                        <span className="tabular-nums ml-1.5 text-[11px] text-muted-foreground line-through">
                          {brl(b.amount, hide)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => actions.toggleBillPaid(b.id, month)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-200 ${
                          paid ? "bg-success/15 text-success hover:bg-success/25" : "bg-warning/15 text-warning hover:bg-warning/25"
                        }`}
                      >
                        {paid ? <span className="inline-flex items-center gap-1"><Check className="h-3 w-3" />Pago</span> : "Pendente"}
                      </button>
                      <button
                        type="button"
                        aria-label="Registrar desconto no mês"
                        title="Desconto no mês (antecipação)"
                        onClick={() => openDiscountModal(b)}
                        className={`rounded p-1.5 transition-colors hover:bg-accent ${
                          monthDiscount > 0 ? "text-success" : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <BadgePercent className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Editar conta"
                        title="Editar conta"
                        onClick={() => openEdit(b)}
                        className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Excluir"
                        onClick={() => actions.remove("bills", b.id)}
                        className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardBox>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar conta ou assinatura">
        {editing && (
          <form onSubmit={saveEdit}>
            <Field label="Categoria">
              <select
                name="category"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="vn-input"
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Descrição">
              <input name="desc" defaultValue={editing.desc} className="vn-input" />
            </Field>
            {editRecurring ? (
              <Field label={`Valor mensal (${sym})`}>
                <input name="amount" type="number" step="0.01" defaultValue={fromBrlInput(editing.amount)} className="vn-input" />
              </Field>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label={`Valor da parcela (${sym})`}>
                  <input name="amount" type="number" step="0.01" defaultValue={fromBrlInput(editing.amount)} className="vn-input" />
                </Field>
                <Field label="Parcelas (1 = à vista)">
                  <input
                    name="installments"
                    type="number"
                    min={1}
                    max={120}
                    defaultValue={editing.installments || 1}
                    className="vn-input"
                  />
                </Field>
              </div>
            )}
            <Field label={editRecurring ? "Início / data de cobrança" : "Data da 1ª fatura / vencimento"}>
              <input name="due" type="date" defaultValue={editing.due || `${month}-10`} className="vn-input" />
            </Field>
            <label className="mb-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editRecurring}
                onChange={(e) => setEditRecurring(e.target.checked)}
                className="accent-primary"
              />
              Repetir todo mês (mensal, independente da categoria)
            </label>
            <Btn type="submit" className="w-full">Salvar alterações</Btn>
          </form>
        )}
      </Modal>

      <Modal open={!!discounting} onClose={() => setDiscounting(null)} title="Desconto no mês por antecipação">
        {discounting && (() => {
          const { discountBrl, finalPaidBrl } = computeDiscountPreview(discounting);
          return (
            <form onSubmit={saveDiscount}>
              <p className="mb-3 text-xs text-muted-foreground">
                <strong className="text-foreground">{discounting.desc}</strong> · Parcela base:{" "}
                <strong className="tabular-nums text-foreground">{brl(discounting.amount, hide)}</strong>. O desconto abate neste mês e no montante restante, sem alterar os valores dos próximos meses.
              </p>

              <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-muted p-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchDiscountMode("paid")}
                  className={`rounded-lg py-1.5 font-medium transition-colors ${
                    discountMode === "paid"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Valor que paguei
                </button>
                <button
                  type="button"
                  onClick={() => switchDiscountMode("discount")}
                  className={`rounded-lg py-1.5 font-medium transition-colors ${
                    discountMode === "discount"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Recebi de desconto
                </button>
              </div>

              <Field
                label={
                  discountMode === "paid"
                    ? `Quanto você pagou neste mês (${sym})`
                    : `Valor do desconto recebido (${sym})`
                }
              >
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={fromBrlInput(discounting.amount)}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder={discountMode === "paid" ? String(fromBrlInput(discounting.amount)) : "0.00"}
                  className="vn-input"
                />
              </Field>

              <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/40 p-3 text-xs">
                <div>
                  <span className="block text-muted-foreground">Desconto calculado</span>
                  <strong className="tabular-nums text-sm text-success">
                    -{brl(discountBrl, hide)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="block text-muted-foreground">Novo valor no mês</span>
                  <strong className="tabular-nums text-sm text-foreground">
                    {brl(finalPaidBrl, hide)}
                  </strong>
                </div>
              </div>

              <Btn type="submit" className="w-full">Salvar desconto</Btn>
            </form>
          );
        })()}
      </Modal>

      {f.modal}
    </>
  );
}