import { createFileRoute } from "@tanstack/react-router";
import { Check, Pencil, Percent, Plus, Repeat, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  brl,
  CATEGORIES,
  billDiscountInMonth,
  billEffectiveAmount,
  billEndMonth,
  billInstallmentNum,
  billRemainingAmount,
  isBillPaid,
  isRecurringBill,
  monthLabel,
  shortMonthLabel,
  toBrl,
  useVn,
  type Bill,
} from "@/lib/vn-store";

export const Route = createFileRoute("/contas")({
  head: () => ({
    meta: [
      { title: "Contas e Assinaturas — VnFinanças" },
      { name: "description", content: "Contas mensais, parcelas, descontos e assinaturas." },
      { property: "og:title", content: "Contas e Assinaturas — VnFinanças" },
      { property: "og:description", content: "Contas mensais, parcelas, descontos e assinaturas." },
    ],
  }),
  component: () => <Shell title="Contas"><Page /></Shell>,
});

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const [editing, setEditing] = useState<Bill | null>(null);
  const [discountTarget, setDiscountTarget] = useState<Bill | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const defaultDue = `${month}-10`;

  const activeBills = data.bills.filter((b) => billInstallmentNum(b, month) > 0);
  const totalMonth = activeBills.reduce((s, b) => s + billEffectiveAmount(b, month), 0);
  const pendingMonth = activeBills
    .filter((b) => !isBillPaid(b, month))
    .reduce((s, b) => s + billEffectiveAmount(b, month), 0);
  const paidMonth = Math.max(0, Math.round((totalMonth - pendingMonth) * 100) / 100);

  function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const category = String(fd.get("category") || editing.category || "Outros");
    const due = String(fd.get("due") || editing.due || defaultDue).trim() || defaultDue;
    const recurring = Boolean(fd.get("recurring"));
    const installments = recurring
      ? 1
      : Math.min(120, Math.max(1, Number(fd.get("installments")) || editing.installments || 1));

    if (!desc || !Number.isFinite(rawAmount) || rawAmount <= 0) return;

    actions.update("bills", editing.id, {
      desc,
      amount: toBrl(rawAmount),
      category,
      due,
      recurring,
      installments,
    });
    setEditing(null);
  }

  function handleSaveDiscount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!discountTarget) return;
    const fd = new FormData(e.currentTarget);
    const rawDiscount = Number(fd.get("discount"));
    const discountBrl = Number.isFinite(rawDiscount) && rawDiscount > 0 ? toBrl(rawDiscount) : 0;
    actions.setBillDiscount(discountTarget.id, month, discountBrl);
    setDiscountTarget(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Contas e Assinaturas</h1>
          <p className="text-sm text-muted-foreground">
            Contas fixas, parcelas, assinaturas e descontos mensais com conversão em{" "}
            {currency === "EUR" ? "Euro (€)" : "Real (R$)"}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("bill")}>
            <Plus className="h-4 w-4" />Nova conta
          </Btn>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="vn-card vn-card-glow p-4">
          <p className="text-xs text-muted-foreground">Total previsto no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold">{brl(totalMonth, hide)}</p>
        </div>
        <div className="vn-card p-4">
          <p className="text-xs text-muted-foreground">Pendente no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-warning">{brl(pendingMonth, hide)}</p>
        </div>
        <div className="vn-card p-4">
          <p className="text-xs text-muted-foreground">Pago no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-success">{brl(paidMonth, hide)}</p>
        </div>
      </div>

      <CardBox title={`Contas de ${monthLabel(month)}`}>
        {activeBills.length === 0 ? (
          <Empty>Nenhuma conta prevista neste mês.</Empty>
        ) : (
          <ul className="divide-y divide-border/80">
            {activeBills.map((b) => {
              const paid = isBillPaid(b, month);
              const recurring = isRecurringBill(b);
              const instNum = billInstallmentNum(b, month);
              const count = b.installments && b.installments > 1 ? b.installments : 1;
              const endMonth = billEndMonth(b);
              const discount = billDiscountInMonth(b, month);
              const effective = billEffectiveAmount(b, month);
              const remaining = billRemainingAmount(b, month);
              const originalTotal = Math.round(b.amount * count * 100) / 100;
              const dayStr = b.due.split("-")[2] ? `dia ${Number(b.due.split("-")[2])}` : b.due;

              return (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`truncate font-medium ${paid ? "text-muted-foreground line-through" : ""}`}>
                        {b.desc}
                      </p>
                      {recurring && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                          <Repeat className="h-3 w-3" />mensal
                        </span>
                      )}
                      {!recurring && count > 1 && (
                        <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                          {instNum}/{count}
                          {endMonth ? ` · acaba em ${shortMonthLabel(endMonth)}` : ""}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {b.category} · {dayStr}
                      {!recurring && count > 1 && (
                        <>
                          {" · restante "}
                          <span className="tabular-nums">{brl(remaining, hide)}</span>
                          {" (de "}
                          <span className="tabular-nums">{brl(originalTotal, hide)}</span>
                          {")"}
                        </>
                      )}
                      {discount > 0 && (
                        <span className="ml-1.5 text-success">
                          · desconto {brl(discount, hide)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="mr-1 text-right">
                      {discount > 0 && (
                        <span className="tabular-nums block text-[11px] text-muted-foreground line-through">
                          {brl(b.amount, hide)}
                        </span>
                      )}
                      <span className="tabular-nums font-medium">{brl(effective, hide)}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => actions.toggleBillPaid(b.id, month)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                        paid
                          ? "bg-success/15 text-success hover:bg-success/25"
                          : "bg-warning/15 text-warning hover:bg-warning/25"
                      }`}
                    >
                      {paid ? (
                        <span className="inline-flex items-center gap-1">
                          <Check className="h-3 w-3" />Paga
                        </span>
                      ) : (
                        "Pendente"
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label="Aplicar desconto na conta"
                      title="Desconto no mês"
                      onClick={() => setDiscountTarget(b)}
                      className={`rounded p-1.5 transition-colors hover:bg-accent ${
                        discount > 0 ? "text-success" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Percent className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      aria-label="Editar conta"
                      title="Editar conta"
                      onClick={() => setEditing(b)}
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      aria-label="Excluir conta"
                      title="Excluir conta"
                      onClick={() => actions.remove("bills", b.id)}
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardBox>

      {/* Modal: Editar conta */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar conta ou assinatura">
        {editing && (
          <form onSubmit={handleSaveEdit}>
            <Field label="Categoria">
              <select name="category" defaultValue={editing.category || "Outros"} className="vn-input">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="O que é / Descrição">
              <input name="desc" defaultValue={editing.desc} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor da parcela (${sym})`}>
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  defaultValue={fromBrlInput(editing.amount)}
                  className="vn-input"
                  required
                />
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
            <Field label="Data da 1ª fatura / vencimento">
              <input name="due" type="date" defaultValue={editing.due} className="vn-input" required />
            </Field>
            <label className="mb-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="recurring"
                defaultChecked={Boolean(editing.recurring)}
                className="accent-primary"
              />
              Repetir todo mês (mensal)
            </label>
            <Btn type="submit" className="w-full">Salvar alterações</Btn>
          </form>
        )}
      </Modal>

      {/* Modal: Desconto no mês */}
      <Modal
        open={!!discountTarget}
        onClose={() => setDiscountTarget(null)}
        title={discountTarget ? `Desconto — ${discountTarget.desc} (${monthLabel(month)})` : "Desconto"}
      >
        {discountTarget && (
          <form onSubmit={handleSaveDiscount}>
            <p className="mb-3 text-xs text-muted-foreground">
              Valor original da conta/parcela: {brl(discountTarget.amount, hide)}. Informe o desconto deste mês ou 0 para remover.
            </p>
            <Field label={`Valor do desconto (${sym})`}>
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
            <Btn type="submit" className="w-full">Aplicar desconto</Btn>
          </form>
        )}
      </Modal>

      {f.modal}
    </>
  );
}