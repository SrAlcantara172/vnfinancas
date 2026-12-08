import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2, Utensils } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Shell, MonthBar, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  addMonths,
  brl,
  CATEGORIES,
  installmentIn,
  invoice,
  isInvoicePaid,
  isMealCard,
  isPurchasePaid,
  mealAvailableInMonth,
  monthLabel,
  toBrl,
  usedLimit,
  useVn,
  type Card,
  type Purchase,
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
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [selectedCardFilter, setSelectedCardFilter] = useState<string>("all");
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));

  const creditCards = data.cards.filter((c) => c.kind !== "meal");
  const mealCards = data.cards.filter((c) => c.kind === "meal");

  const filteredCardId = selectedCardFilter === "all" ? null : selectedCardFilter;
  const creditTotal = invoice(data, filteredCardId, month);

  const creditItems = data.purchases.filter(
    (p) =>
      !isMealCard(data, p.cardId) &&
      installmentIn(p, month) > 0 &&
      (selectedCardFilter === "all" || p.cardId === selectedCardFilter),
  );
  const mealItems = data.purchases.filter((p) => isMealCard(data, p.cardId) && p.month === month);

  function savePurchaseEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingPurchase) return;
    const fd = new FormData(e.currentTarget);
    const desc = String(fd.get("desc") || "").trim();
    const rawAmount = Number(fd.get("amount"));
    const cardId = String(fd.get("cardId") || editingPurchase.cardId);
    const category = String(fd.get("category") || editingPurchase.category || "Outros");
    const recurring = Boolean(fd.get("recurring"));
    const installments = recurring
      ? 1
      : Math.min(120, Math.max(1, Number(fd.get("installments")) || editingPurchase.installments || 1));
    const targetMonth = String(fd.get("month") || editingPurchase.month || month).trim() || month;

    if (!desc || !Number.isFinite(rawAmount) || rawAmount <= 0) return;

    actions.update("purchases", editingPurchase.id, {
      desc,
      amount: toBrl(rawAmount),
      cardId,
      category,
      recurring,
      installments,
      month: targetMonth,
    });
    setEditingPurchase(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Cartões e Faturas</h1>
          <p className="text-sm text-muted-foreground">Limite, faturas do mês, vale-refeição e compras lançadas.</p>
        </div>
        <MonthBar />
      </div>

      {/* Cards de cada cartão com resumo da fatura */}
      <div className="mb-4 grid gap-4 md:grid-cols-2">
        {creditCards.map((c) => {
          const used = usedLimit(data, c.id, month);
          const freeLimit = c.limit - used;
          const nowInv = invoice(data, c.id, month);
          const nextInv = invoice(data, c.id, addMonths(month, 1));
          const paid = isInvoicePaid(c, month, data);
          const isSelected = selectedCardFilter === c.id;

          return (
            <CardBox
              key={c.id}
              title={c.name}
              sub={`Fecha dia ${c.closingDay ?? 28} · Vence dia ${c.dueDay}${c.last4 ? ` · •••• ${c.last4}` : ""}`}
              className={`vn-card-glow ${isSelected ? "ring-1 ring-primary" : ""}`}
              action={
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => actions.toggleInvoicePaid(c.id, month)}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                      paid ? "bg-success/15 text-success" : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {paid ? "Fatura paga" : "Marcar paga"}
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
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <p className="text-xs text-muted-foreground">Limite</p>
                  <p className="tabular-nums font-medium">{brl(c.limit, hide)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Limite livre</p>
                  <p className={`tabular-nums font-medium ${freeLimit < 0 ? "text-destructive" : ""}`}>
                    {brl(freeLimit, hide)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Fatura {monthLabel(month).slice(0, 3)}</p>
                  <p className={`tabular-nums font-medium ${paid ? "text-success line-through" : "text-warning"}`}>
                    {brl(nowInv, hide)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Próxima</p>
                  <p className="tabular-nums font-medium">{brl(nextInv, hide)}</p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5 text-xs">
                <span className="text-muted-foreground">
                  {paid ? "Fatura do mês quitada" : `Fatura vence dia ${c.dueDay}`}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCardFilter(isSelected ? "all" : c.id)}
                  className="font-medium text-primary hover:underline"
                >
                  {isSelected ? "Mostrar todos os cartões" : "Filtrar compras deste cartão"}
                </button>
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
                  <p className={`tabular-nums font-medium ${available < 0 ? "text-destructive" : "text-success"}`}>
                    {brl(available, hide)}
                  </p>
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

      {/* Lista de compras com editar e excluir */}
      <CardBox
        title={
          selectedCardFilter === "all"
            ? "Compras no cartão de crédito"
            : `Compras — ${data.cards.find((c) => c.id === selectedCardFilter)?.name ?? "Cartão"}`
        }
        sub={<span className="tabular-nums">Total no mês: {brl(creditTotal, hide)}</span>}
        action={
          <div className="flex items-center gap-2">
            {selectedCardFilter !== "all" && (
              <Btn variant="ghost" onClick={() => setSelectedCardFilter("all")}>
                Ver todos
              </Btn>
            )}
            <Btn onClick={() => f.open("purchase")}>
              <Plus className="h-4 w-4" />Nova compra
            </Btn>
          </div>
        }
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
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="tabular-nums mr-1 text-sm font-medium">{brl(val, hide)}</span>
                    <button
                      type="button"
                      aria-label="Editar compra"
                      title="Editar compra"
                      onClick={() => setEditingPurchase(p)}
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Excluir compra"
                      title="Excluir compra"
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
          <CardBox title="Gastos no vale-refeição" sub={monthLabel(month)}>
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

      {/* Modal para editar compra */}
      <Modal
        open={!!editingPurchase}
        onClose={() => setEditingPurchase(null)}
        title="Editar compra no cartão"
      >
        {editingPurchase && (
          <form onSubmit={savePurchaseEdit}>
            <Field label="Cartão">
              <select name="cardId" defaultValue={editingPurchase.cardId} className="vn-input">
                {creditCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Descrição">
              <input name="desc" defaultValue={editingPurchase.desc} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor da parcela / compra (${sym})`}>
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  defaultValue={fromBrlInput(editingPurchase.amount)}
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
                  defaultValue={editingPurchase.installments || 1}
                  className="vn-input"
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Categoria">
                <select name="category" defaultValue={editingPurchase.category || "Outros"} className="vn-input">
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Mês inicial">
                <input name="month" type="month" defaultValue={editingPurchase.month} className="vn-input" />
              </Field>
            </div>
            <label className="mb-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="recurring"
                defaultChecked={Boolean(editingPurchase.recurring)}
                className="accent-primary"
              />
              Repetir todo mês (assinatura recorrente)
            </label>
            <Btn type="submit" className="w-full">
              Salvar alterações
            </Btn>
          </form>
        )}
      </Modal>

      {/* Modal para editar saldo do vale-refeição */}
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