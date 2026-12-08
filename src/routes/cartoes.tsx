import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2, Utensils } from "lucide-react";
import { useState } from "react";
import { Shell, MonthBar, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  addMonths,
  brl,
  installmentIn,
  invoice,
  isMealCard,
  isPurchasePaid,
  mealAvailableInMonth,
  monthLabel,
  toBrl,
  usedLimit,
  useVn,
  type Card,
} from "@/lib/vn-store";

export const Route = createFileRoute("/cartoes")({
  head: () => ({
    meta: [
      { title: "Cartões e Faturas — VnFinanças" },
      { name: "description", content: "Limite, faturas do mês e compras parceladas ou recorrentes." },
      { property: "og:title", content: "Cartões e Faturas — VnFinanças" },
      { property: "og:description", content: "Limite, faturas do mês e compras parceladas ou recorrentes." },
    ],
  }),
  component: () => <Shell title="Cartões"><Page /></Shell>,
});

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const [editingMeal, setEditingMeal] = useState<{ card: Card; currentAvailable: number } | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const creditCards = data.cards.filter((c) => c.kind !== "meal");
  const mealCards = data.cards.filter((c) => c.kind === "meal");
  const creditTotal = invoice(data, null, month);
  const creditItems = data.purchases.filter((p) => !isMealCard(data, p.cardId) && installmentIn(p, month) > 0);
  const mealItems = data.purchases.filter((p) => isMealCard(data, p.cardId) && p.month === month);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Cartões e Faturas</h1>
          <p className="text-sm text-muted-foreground">Limite, faturas do mês, vale-refeição e compras lançadas.</p>
        </div>
        <MonthBar />
      </div>

      <div className="mb-4 grid gap-4 md:grid-cols-2">
        {creditCards.map((c) => {
          const used = usedLimit(data, c.id, month);
          const freeLimit = c.limit - used;
          const nowInv = invoice(data, c.id, month);
          const nextInv = invoice(data, c.id, addMonths(month, 1));
          return (
            <CardBox
              key={c.id}
              title={c.name}
              sub={`Fecha dia ${c.closingDay ?? 28} · Vence dia ${c.dueDay}${c.last4 ? ` · •••• ${c.last4}` : ""}`}
              className="vn-card-glow"
              action={
                <button
                  type="button"
                  aria-label="Excluir cartão"
                  onClick={() => actions.remove("cards", c.id)}
                  className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              }
            >
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div><p className="text-xs text-muted-foreground">Limite</p><p className="tabular-nums font-medium">{brl(c.limit, hide)}</p></div>
                <div><p className="text-xs text-muted-foreground">Limite livre</p><p className={`tabular-nums font-medium ${freeLimit < 0 ? "text-destructive" : ""}`}>{brl(freeLimit, hide)}</p></div>
                <div><p className="text-xs text-muted-foreground">Fatura {monthLabel(month).slice(0, 3)}</p><p className="tabular-nums font-medium text-warning">{brl(nowInv, hide)}</p></div>
                <div><p className="text-xs text-muted-foreground">Próxima</p><p className="tabular-nums font-medium">{brl(nextInv, hide)}</p></div>
              </div>
            </CardBox>
          );
        })}

        {mealCards.map((c) => {
          const { available, carryover, spent } = mealAvailableInMonth(data, c, month);
          return (
            <CardBox
              key={c.id}
              title={c.name}
              sub={`Vale-refeição · Recarga mensal: ${brl(c.limit, hide)}`}
              icon={<Utensils className="h-4 w-4 text-primary" />}
              className="vn-card-glow-blue"
              action={
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditingMeal({ card: c, currentAvailable: available })}
                    className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <Pencil className="h-3 w-3" />
                    Editar saldo do mês
                  </button>
                  <button
                    type="button"
                    aria-label="Excluir cartão"
                    onClick={() => actions.remove("cards", c.id)}
                    className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              }
            >
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Saldo disponível no mês</p>
                  <p className={`tabular-nums font-medium ${available < 0 ? "text-destructive" : "text-success"}`}>{brl(available, hide)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Gasto no mês</p>
                  <p className="tabular-nums font-medium text-warning">{brl(spent, hide)}</p>
                </div>
              </div>
              {carryover > 0 && (
                <p className="tabular-nums mt-2 text-xs text-success">+{brl(carryover, hide)} acumulado do mês anterior</p>
              )}
            </CardBox>
          );
        })}
      </div>

      <CardBox
        title="Compras no cartão de crédito"
        sub={<span className="tabular-nums">Total no mês: {brl(creditTotal, hide)}</span>}
        className="vn-card-glow"
        action={<Btn onClick={() => f.open("purchase")}><Plus className="h-4 w-4" />Nova compra</Btn>}
      >
        {creditItems.length === 0 ? (
          <Empty>Nenhuma compra neste mês.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {creditItems.map((p) => {
              const card = data.cards.find((c) => c.id === p.cardId);
              const val = installmentIn(p, month);
              const paid = isPurchasePaid(p, month);
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className={`truncate text-sm ${paid ? "text-muted-foreground line-through" : ""}`}>{p.desc}</p>
                    <p className="text-xs text-muted-foreground">
                      {card?.name} · {p.category}
                      {p.recurring ? " · assinatura mensal" : p.installments > 1 ? ` · ${monthDiffLabel(p.month, month)}/${p.installments}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-sm font-medium">{brl(val, hide)}</span>
                    <button
                      type="button"
                      aria-label="Excluir compra"
                      onClick={() => actions.remove("purchases", p.id)}
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardBox>

      {mealItems.length > 0 && (
        <div className="mt-4">
          <CardBox title="Gastos no vale-refeição" sub={monthLabel(month)} className="vn-card-glow">
            <ul className="divide-y divide-border">
              {mealItems.map((p) => {
                const card = data.cards.find((c) => c.id === p.cardId);
                return (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate">{p.desc}</p>
                      <p className="text-xs text-muted-foreground">{card?.name}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums font-medium text-warning">{brl(p.amount, hide)}</span>
                      <button
                        type="button"
                        aria-label="Excluir gasto"
                        onClick={() => actions.remove("purchases", p.id)}
                        className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardBox>
        </div>
      )}

      <Modal
        open={!!editingMeal}
        onClose={() => setEditingMeal(null)}
        title={editingMeal ? `Saldo em ${editingMeal.card.name} (${monthLabel(month)})` : "Editar saldo"}
      >
        {editingMeal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const val = Number(fd.get("available"));
              if (!Number.isFinite(val) || val < 0) return;
              actions.setMealMonthBalance(editingMeal.card.id, month, toBrl(val));
              setEditingMeal(null);
            }}
          >
            <p className="mb-3 text-xs text-muted-foreground">
              Altera apenas o saldo disponível neste mês. O valor da recarga mensal ({brl(editingMeal.card.limit, hide)}) continua intacto.
            </p>
            <Field label={`Quanto tem disponível no mês (${sym})`}>
              <input
                name="available"
                type="number"
                step="0.01"
                min="0"
                defaultValue={Number((currency === "EUR" ? editingMeal.currentAvailable / rate : editingMeal.currentAvailable).toFixed(2))}
                className="vn-input"
                required
              />
            </Field>
            <Btn type="submit" className="w-full">Salvar saldo do mês</Btn>
          </form>
        )}
      </Modal>

      {f.modal}
    </>
  );
}

function monthDiffLabel(startMonth: string, currentMonth: string): number {
  const [sy, sm] = startMonth.split("-").map(Number);
  const [cy, cm] = currentMonth.split("-").map(Number);
  return Math.max(1, (cy! - sy!) * 12 + (cm! - sm!) + 1);
}