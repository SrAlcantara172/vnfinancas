import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Pencil, Percent, Plus, Repeat, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  brl,
  CATEGORIES,
  incomeInMonth,
  invoice,
  isRecurringBill,
  isRecurringTransfer,
  isTransferDone,
  monthLabel,
  shortMonthLabel,
  summary,
  toBrl,
  transferDiscountInMonth,
  transferEffectiveAmount,
  transferEndMonth,
  transferInstallmentNum,
  transferRemainingAmount,
  useVn,
  type Transfer,
} from "@/lib/vn-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Visão geral — VnFinanças" },
      { name: "description", content: "Resumo mensal de rendas, contas, transferências e cartões." },
      { property: "og:title", content: "Visão geral — VnFinanças" },
      { property: "og:description", content: "Resumo mensal de rendas, contas, transferências e cartões." },
    ],
  }),
  component: () => <Shell title="Visão geral"><Page /></Shell>,
});

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const [editingTransfer, setEditingTransfer] = useState<Transfer | null>(null);
  const [discountTransfer, setDiscountTransfer] = useState<Transfer | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const s = summary(data, month);
  const monthIncomes = data.incomes.filter((i) => incomeInMonth(i, month));
  const activeTransfers = data.transfers.filter((t) => transferInstallmentNum(t, month) > 0);
  const creditCards = data.cards.filter((c) => c.kind !== "meal");

  function saveTransferEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingTransfer) return;
    const fd = new FormData(e.currentTarget);
    const person = String(fd.get("person") || "").trim();
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const category = String(fd.get("category") || editingTransfer.category || "Outros");
    const date = String(fd.get("date") || editingTransfer.date || `${month}-10`).trim() || `${month}-10`;
    const recurring = Boolean(fd.get("recurring"));
    const installments = recurring
      ? 1
      : Math.min(120, Math.max(1, Number(fd.get("installments")) || editingTransfer.installments || 1));

    if (!person || !Number.isFinite(rawAmount) || rawAmount <= 0) return;

    actions.update("transfers", editingTransfer.id, {
      person,
      desc: desc || person,
      amount: toBrl(rawAmount),
      category,
      date,
      recurring,
      installments,
    });
    setEditingTransfer(null);
  }

  function saveTransferDiscount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!discountTransfer) return;
    const fd = new FormData(e.currentTarget);
    const rawDiscount = Number(fd.get("discount"));
    const discountBrl = Number.isFinite(rawDiscount) && rawDiscount > 0 ? toBrl(rawDiscount) : 0;
    actions.setTransferDiscount(discountTransfer.id, month, discountBrl);
    setDiscountTransfer(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Visão geral</h1>
          <p className="text-sm text-muted-foreground">
            Resumo de {monthLabel(month)} com conversão em {currency === "EUR" ? "Euro (€)" : "Real (R$)"}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("transfer")}>
            <Plus className="h-4 w-4" />Nova transferência
          </Btn>
        </div>
      </div>

      {/* Cards de resumo */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="vn-card vn-card-glow p-4">
          <p className="text-xs text-muted-foreground">Rendas no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-success">{brl(s.income, hide)}</p>
        </div>
        <div className="vn-card p-4">
          <p className="text-xs text-muted-foreground">Contas + Cartões</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-warning">{brl(s.expenses, hide)}</p>
        </div>
        <div className="vn-card p-4">
          <p className="text-xs text-muted-foreground">Transferências no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold">{brl(s.transfersTotal, hide)}</p>
        </div>
        <div className="vn-card p-4">
          <p className="text-xs text-muted-foreground">Saldo livre previsto</p>
          <p className={`tabular-nums mt-1 text-xl font-semibold ${s.free < 0 ? "text-destructive" : "text-success"}`}>
            {brl(s.free, hide)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Transferências com mesma estrutura de Contas + Pessoa */}
        <CardBox
          title="Transferências do mês"
          sub={
            activeTransfers.length > 0
              ? `Pendente: ${brl(s.transfersPending, hide)} · Enviado: ${brl(s.transfersDone, hide)}`
              : "Repasses mensais e parcelas"
          }
          action={
            <Link to="/transferencias" className="text-xs text-primary hover:underline">
              Ver todas
            </Link>
          }
        >
          {activeTransfers.length === 0 ? (
            <Empty>Nenhuma transferência neste mês.</Empty>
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
                const labelTitle = t.desc && t.desc.trim() && t.desc !== t.person ? `${t.desc} · ${t.person}` : t.person;

                return (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`truncate font-medium ${done ? "text-muted-foreground line-through" : ""}`}>
                          {labelTitle}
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
                        aria-label="Desconto na transferência"
                        title="Desconto no mês"
                        onClick={() => setDiscountTransfer(t)}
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
                        onClick={() => setEditingTransfer(t)}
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

        {/* Rendas e Faturas de Cartão do mês */}
        <div className="space-y-4">
          <CardBox
            title="Rendas do mês"
            action={
              <Link to="/rendas" className="text-xs text-primary hover:underline">
                Gerenciar
              </Link>
            }
          >
            {monthIncomes.length === 0 ? (
              <Empty>Nenhuma renda lançada neste mês.</Empty>
            ) : (
              <ul className="divide-y divide-border/80">
                {monthIncomes.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="truncate">{i.desc}</span>
                    <span className="tabular-nums font-medium text-success">{brl(i.amount, hide)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBox>

          <CardBox
            title="Faturas de crédito"
            action={
              <Link to="/cartoes" className="text-xs text-primary hover:underline">
                Ver cartões
              </Link>
            }
          >
            {creditCards.length === 0 ? (
              <Empty>Nenhum cartão de crédito cadastrado.</Empty>
            ) : (
              <ul className="divide-y divide-border/80">
                {creditCards.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="truncate">{c.name}</span>
                    <span className="tabular-nums font-medium text-warning">{brl(invoice(data, c.id, month), hide)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBox>
        </div>
      </div>

      {/* Modal: Editar transferência */}
      <Modal open={!!editingTransfer} onClose={() => setEditingTransfer(null)} title="Editar transferência">
        {editingTransfer && (
          <form onSubmit={saveTransferEdit}>
            <Field label="Pessoa">
              <input name="person" defaultValue={editingTransfer.person} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="O que é / Descrição">
                <input name="desc" defaultValue={editingTransfer.desc ?? editingTransfer.person} className="vn-input" />
              </Field>
              <Field label="Categoria">
                <select name="category" defaultValue={editingTransfer.category || "Outros"} className="vn-input">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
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
                  defaultValue={fromBrlInput(editingTransfer.amount)}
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
                  defaultValue={editingTransfer.installments || 1}
                  className="vn-input"
                />
              </Field>
            </div>
            <Field label="Data de referência / vencimento">
              <input name="date" type="date" defaultValue={editingTransfer.date} className="vn-input" required />
            </Field>
            <label className="mb-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="recurring"
                defaultChecked={isRecurringBill({
                  id: editingTransfer.id,
                  desc: editingTransfer.desc ?? editingTransfer.person,
                  amount: editingTransfer.amount,
                  category: editingTransfer.category ?? "Outros",
                  due: editingTransfer.date,
                  paid: editingTransfer.done,
                  recurring: editingTransfer.recurring,
                })}
                className="accent-primary"
              />
              Repetir todo mês (mensal)
            </label>
            <Btn type="submit" className="w-full">Salvar alterações</Btn>
          </form>
        )}
      </Modal>

      {/* Modal: Desconto na transferência */}
      <Modal
        open={!!discountTransfer}
        onClose={() => setDiscountTransfer(null)}
        title={discountTransfer ? `Desconto — ${discountTransfer.desc || discountTransfer.person} (${monthLabel(month)})` : "Desconto"}
      >
        {discountTransfer && (
          <form onSubmit={saveTransferDiscount}>
            <p className="mb-3 text-xs text-muted-foreground">
              Valor original: {brl(discountTransfer.amount, hide)}. Informe o desconto deste mês ou 0 para remover.
            </p>
            <Field label={`Valor do desconto (${sym})`}>
              <input
                name="discount"
                type="number"
                step="0.01"
                min="0"
                max={fromBrlInput(discountTransfer.amount)}
                defaultValue={fromBrlInput(transferDiscountInMonth(discountTransfer, month))}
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