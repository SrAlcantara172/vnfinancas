import { createFileRoute } from "@tanstack/react-router";
import { Check, Pencil, Percent, Plus, Repeat, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MonthBar, Shell } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  brl,
  CATEGORIES,
  isRecurringTransfer,
  isTransferDone,
  monthLabel,
  shortMonthLabel,
  toBrl,
  transferDiscountInMonth,
  transferEffectiveAmount,
  transferEndMonth,
  transferInstallmentNum,
  transferRemainingAmount,
  uid,
  useVn,
  type Transfer,
} from "@/lib/vn-store";

export const Route = createFileRoute("/transferencias")({
  head: () => ({
    meta: [
      { title: "Transferências — VnFinanças" },
      { name: "description", content: "Repasses mensais, parcelas e transferências por pessoa." },
      { property: "og:title", content: "Transferências — VnFinanças" },
      { property: "og:description", content: "Repasses mensais, parcelas e transferências por pessoa." },
    ],
  }),
  component: () => <Shell title="Transferências"><Page /></Shell>,
});

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const [openNew, setOpenNew] = useState(false);
  const [editing, setEditing] = useState<Transfer | null>(null);
  const [discountTarget, setDiscountTarget] = useState<Transfer | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const defaultDate = `${month}-10`;

  const activeTransfers = data.transfers.filter((t) => transferInstallmentNum(t, month) > 0);
  const totalMonth = activeTransfers.reduce((s, t) => s + transferEffectiveAmount(t, month), 0);
  const doneMonth = activeTransfers
    .filter((t) => isTransferDone(t, month))
    .reduce((s, t) => s + transferEffectiveAmount(t, month), 0);
  const pendingMonth = Math.max(0, Math.round((totalMonth - doneMonth) * 100) / 100);

  function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const person = String(fd.get("person") || "").trim();
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const category = String(fd.get("category") || "Outros");
    const date = String(fd.get("date") || defaultDate).trim() || defaultDate;
    const recurring = Boolean(fd.get("recurring"));
    const installments = recurring
      ? 1
      : Math.min(120, Math.max(1, Number(fd.get("installments")) || 1));
    const done = Boolean(fd.get("done"));
    const targetMonth = date.slice(0, 7) || month;

    if (!person || !Number.isFinite(rawAmount) || rawAmount <= 0) return;

    const newTransfer: Transfer = {
      id: uid(),
      person,
      desc: desc || person,
      category,
      amount: toBrl(rawAmount),
      date,
      done,
      installments,
      recurring,
      paidMonths: done ? { [targetMonth]: true } : {},
      discountsByMonth: {},
    };

    actions.add("transfers", newTransfer);
    setOpenNew(false);
  }

  function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    const person = String(fd.get("person") || "").trim();
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const category = String(fd.get("category") || editing.category || "Outros");
    const date = String(fd.get("date") || editing.date || defaultDate).trim() || defaultDate;
    const recurring = Boolean(fd.get("recurring"));
    const installments = recurring
      ? 1
      : Math.min(120, Math.max(1, Number(fd.get("installments")) || editing.installments || 1));

    if (!person || !Number.isFinite(rawAmount) || rawAmount <= 0) return;

    actions.update("transfers", editing.id, {
      person,
      desc: desc || person,
      amount: toBrl(rawAmount),
      category,
      date,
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
    actions.setTransferDiscount(discountTarget.id, month, discountBrl);
    setDiscountTarget(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Transferências</h1>
          <p className="text-sm text-muted-foreground">
            Repasses por pessoa, recorrências mensais e parcelas com desconto e status mensal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => setOpenNew(true)}>
            <Plus className="h-4 w-4" />Nova transferência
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
          <p className="text-xs text-muted-foreground">Enviado no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-success">{brl(doneMonth, hide)}</p>
        </div>
      </div>

      <CardBox title={`Transferências de ${monthLabel(month)}`}>
        {activeTransfers.length === 0 ? (
          <Empty>Nenhuma transferência prevista neste mês.</Empty>
        ) : (
          <ul className="divide-y divide-border/80">
            {activeTransfers.map((t) => {
              const done = isTransferDone(t, month);
              const recurring = isRecurringTransfer(t);
              const instNum = transferInstallmentNum(t, month);
              const count = t.installments && t.installments > 1 ? t.installments : 1;
              const endMonth = transferEndMonth(t);
              const discount = transferDiscountInMonth(t, month);
              const effective = transferEffectiveAmount(t, month);
              const remaining = transferRemainingAmount(t, month);
              const originalTotal = Math.round(t.amount * count * 100) / 100;
              const dayStr = t.date.split("-")[2] ? `dia ${Number(t.date.split("-")[2])}` : t.date;
              const titleText = t.desc && t.desc.trim() && t.desc !== t.person ? `${t.desc} · ${t.person}` : t.person;

              return (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`truncate font-medium ${done ? "text-muted-foreground line-through" : ""}`}>
                        {titleText}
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
                      Para: <span className="text-foreground/90">{t.person}</span>
                      {" · "}
                      {t.category || "Outros"}
                      {" · "}
                      {dayStr}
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
                          {brl(t.amount, hide)}
                        </span>
                      )}
                      <span className="tabular-nums font-medium">{brl(effective, hide)}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => actions.toggleTransferDone(t.id, month)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                        done
                          ? "bg-success/15 text-success hover:bg-success/25"
                          : "bg-warning/15 text-warning hover:bg-warning/25"
                      }`}
                    >
                      {done ? (
                        <span className="inline-flex items-center gap-1">
                          <Check className="h-3 w-3" />Enviada
                        </span>
                      ) : (
                        "Pendente"
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label="Aplicar desconto na transferência"
                      title="Desconto no mês"
                      onClick={() => setDiscountTarget(t)}
                      className={`rounded p-1.5 transition-colors hover:bg-accent ${
                        discount > 0 ? "text-success" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Percent className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      aria-label="Editar transferência"
                      title="Editar transferência"
                      onClick={() => setEditing(t)}
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      aria-label="Excluir transferência"
                      title="Excluir transferência"
                      onClick={() => actions.remove("transfers", t.id)}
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

      {/* Modal: Nova transferência */}
      <Modal open={openNew} onClose={() => setOpenNew(false)} title="Nova transferência">
        <form onSubmit={handleCreate}>
          <Field label="Pessoa">
            <input name="person" placeholder="Ex: Marcia (Mãe)" className="vn-input" required />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="O que é / Descrição">
              <input name="desc" placeholder="Ex: Empréstimo / Ajuda mensal" className="vn-input" />
            </Field>
            <Field label="Categoria">
              <select name="category" defaultValue="Empréstimo" className="vn-input">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Valor da parcela / repasse (${sym})`}>
              <input name="amount" type="number" step="0.01" min="0.01" placeholder="517.04" className="vn-input" required />
            </Field>
            <Field label="Parcelas (1 = à vista)">
              <input name="installments" type="number" min={1} max={120} defaultValue={1} className="vn-input" />
            </Field>
          </div>
          <Field label="Data de referência / vencimento">
            <input name="date" type="date" defaultValue={defaultDate} className="vn-input" required />
          </Field>
          <label className="mb-2 flex items-center gap-2 text-sm">
            <input type="checkbox" name="recurring" className="accent-primary" />
            Repetir todo mês (mensal)
          </label>
          <label className="mb-4 flex items-center gap-2 text-sm">
            <input type="checkbox" name="done" className="accent-primary" />
            Já está enviada neste mês
          </label>
          <Btn type="submit" className="w-full">Salvar</Btn>
        </form>
      </Modal>

      {/* Modal: Editar transferência */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar transferência">
        {editing && (
          <form onSubmit={handleSaveEdit}>
            <Field label="Pessoa">
              <input name="person" defaultValue={editing.person} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="O que é / Descrição">
                <input name="desc" defaultValue={editing.desc ?? editing.person} className="vn-input" />
              </Field>
              <Field label="Categoria">
                <select name="category" defaultValue={editing.category || "Outros"} className="vn-input">
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor da parcela / repasse (${sym})`}>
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
            <Field label="Data de referência / vencimento">
              <input name="date" type="date" defaultValue={editing.date} className="vn-input" required />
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
        title={discountTarget ? `Desconto — ${discountTarget.desc || discountTarget.person} (${monthLabel(month)})` : "Desconto"}
      >
        {discountTarget && (
          <form onSubmit={handleSaveDiscount}>
            <p className="mb-3 text-xs text-muted-foreground">
              Valor original da parcela/repasse: {brl(discountTarget.amount, hide)}. Informe o desconto deste mês ou 0 para remover.
            </p>
            <Field label={`Valor do desconto (${sym})`}>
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
            <Btn type="submit" className="w-full">Aplicar desconto</Btn>
          </form>
        )}
      </Modal>
    </>
  );
}