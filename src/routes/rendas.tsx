import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  brl,
  incomeInMonth,
  isRecurringIncome,
  monthLabel,
  toBrl,
  useVn,
  type Income,
} from "@/lib/vn-store";

export const Route = createFileRoute("/rendas")({
  head: () => ({
    meta: [
      { title: "Rendas — VnFinanças" },
      { name: "description", content: "Salários, rendas extras e entradas recorrentes no mês." },
      { property: "og:title", content: "Rendas — VnFinanças" },
      { property: "og:description", content: "Salários, rendas extras e entradas recorrentes no mês." },
    ],
  }),
  component: () => <Shell title="Rendas"><Page /></Shell>,
});

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const [editing, setEditing] = useState<Income | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const monthIncomes = data.incomes.filter((i) => incomeInMonth(i, month));
  const totalMonth = monthIncomes.reduce((s, i) => s + i.amount, 0);
  const recurringMonth = monthIncomes.filter((i) => isRecurringIncome(i)).reduce((s, i) => s + i.amount, 0);
  const extraMonth = Math.max(0, Math.round((totalMonth - recurringMonth) * 100) / 100);

  function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const targetMonth = String(fd.get("month") || editing.month || month).trim() || month;
    const recurring = Boolean(fd.get("recurring"));

    if (!desc || !Number.isFinite(rawAmount) || rawAmount <= 0) return;

    actions.update("incomes", editing.id, {
      desc,
      amount: toBrl(rawAmount),
      month: targetMonth,
      recurring,
    });
    setEditing(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Rendas</h1>
          <p className="text-sm text-muted-foreground">
            Entradas mensais e rendas extras com conversão em {currency === "EUR" ? "Euro (€)" : "Real (R$)"}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("income")}>
            <Plus className="h-4 w-4" />Nova renda
          </Btn>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="vn-card vn-card-glow p-4">
          <p className="text-xs text-muted-foreground">Total de rendas no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-success">{brl(totalMonth, hide)}</p>
        </div>
        <div className="vn-card p-4">
          <p className="text-xs text-muted-foreground">Recorrentes (mensal)</p>
          <p className="tabular-nums mt-1 text-xl font-semibold">{brl(recurringMonth, hide)}</p>
        </div>
        <div className="vn-card p-4">
          <p className="text-xs text-muted-foreground">Avulsas / extras no mês</p>
          <p className="tabular-nums mt-1 text-xl font-semibold">{brl(extraMonth, hide)}</p>
        </div>
      </div>

      <CardBox title={`Entradas de ${monthLabel(month)}`}>
        {monthIncomes.length === 0 ? (
          <Empty>Nenhuma renda lançada neste mês.</Empty>
        ) : (
          <ul className="divide-y divide-border/80">
            {monthIncomes.map((i) => {
              const recurring = isRecurringIncome(i);
              return (
                <li key={i.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{i.desc}</p>
                      {recurring && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                          <Repeat className="h-3 w-3" />mensal
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {recurring ? `Recorrente desde ${monthLabel(i.month)}` : `Referente a ${monthLabel(i.month)}`}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="tabular-nums mr-1 font-medium text-success">{brl(i.amount, hide)}</span>
                    <button
                      type="button"
                      aria-label="Editar renda"
                      title="Editar renda"
                      onClick={() => setEditing(i)}
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Excluir renda"
                      title="Excluir renda"
                      onClick={() => actions.remove("incomes", i.id)}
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

      {/* Modal: Editar renda */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar renda">
        {editing && (
          <form onSubmit={handleSaveEdit}>
            <Field label="Descrição">
              <input name="desc" defaultValue={editing.desc} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor (${sym})`}>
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
              <Field label="Mês">
                <input name="month" type="month" defaultValue={editing.month} className="vn-input" required />
              </Field>
            </div>
            <label className="mb-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="recurring"
                defaultChecked={isRecurringIncome(editing)}
                className="accent-primary"
              />
              Repetir todo mês (mensal)
            </label>
            <Btn type="submit" className="w-full">Salvar alterações</Btn>
          </form>
        )}
      </Modal>

      {f.modal}
    </>
  );
}