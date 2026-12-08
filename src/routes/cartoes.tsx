import { createFileRoute } from "@tanstack/react-router";
import { ArrowRightLeft, Check, Pencil, Plus, RotateCcw, Trash2, Utensils } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Shell, MonthBar, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import {
  actions,
  addMonths,
  brl,
  cardInvoiceRefundInMonth,
  CATEGORIES,
  installmentIn,
  invoice,
  isInvoicePaid,
  isPurchasePaid,
  mealAvailableInMonth,
  monthLabel,
  purchaseGrossInMonth,
  purchaseRefundInMonth,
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
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [editingMeal, setEditingMeal] = useState<{ card: Card; currentAvailable: number } | null>(null);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [refundCard, setRefundCard] = useState<Card | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));

  const creditCards = data.cards.filter((c) => c.kind !== "meal");
  const mealCards = data.cards.filter((c) => c.kind === "meal");
  const creditTotal = invoice(data, null, month);

  function saveCardEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingCard) return;
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") || "").trim();
    const rawLimit = Number(fd.get("limit"));
    const rawLast4 = String(fd.get("last4") || "").replace(/\D/g, "").slice(0, 4);
    const closingDay = Math.min(31, Math.max(1, Number(fd.get("closingDay")) || editingCard.closingDay || 28));
    const dueDay = Math.min(31, Math.max(1, Number(fd.get("dueDay")) || editingCard.dueDay || 10));

    if (!name || !Number.isFinite(rawLimit) || rawLimit < 0) return;

    const payload: Partial<Card> = {
      name,
      limit: toBrl(rawLimit),
      last4: rawLast4 || editingCard.last4 || "",
      ...(editingCard.kind === "meal" ? {} : { closingDay, dueDay }),
    };

    actions.update("cards", editingCard.id, payload);
    setEditingCard(null);
  }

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

  function saveInvoiceRefund(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!refundCard) return;
    const fd = new FormData(e.currentTarget);
    const rawRefund = Number(fd.get("refundAmount"));
    const refundBrl = Number.isFinite(rawRefund) && rawRefund > 0 ? toBrl(rawRefund) : 0;
    actions.setInvoiceRefund(refundCard.id, month, refundBrl);
    setRefundCard(null);
  }

  function renderPurchaseList(items: Purchase[], isMeal: boolean) {
    if (items.length === 0) {
      return (
        <p className="mt-4 rounded-xl border border-dashed border-border/80 px-3 py-2.5 text-center text-xs text-muted-foreground">
          {isMeal ? "Nenhum gasto registrado neste mês." : "Nenhuma compra neste mês."}
        </p>
      );
    }

    return (
      <ul className="mt-4 divide-y divide-border/80 border-t border-border/80 pt-1">
        {items.map((p) => {
          const gross = isMeal ? p.amount : purchaseGrossInMonth(p, month);
          const refund = purchaseRefundInMonth(p, month);
          const net = isMeal ? Math.max(0, Math.round((p.amount - refund) * 100) / 100) : installmentIn(p, month);
          const paid = !isMeal && isPurchasePaid(p, month);

          return (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className={`truncate ${paid ? "text-muted-foreground line-through" : ""}`}>{p.desc}</p>
                <p className="text-xs text-muted-foreground">
                  {p.category}
                  {!isMeal && p.recurring
                    ? " · assinatura mensal"
                    : !isMeal && p.installments > 1
                      ? ` · ${monthDiffLabel(p.month, month)}/${p.installments}`
                      : ""}
                  {paid && (
                    <span className="ml-1.5 text-success">· pago</span>
                  )}
                  {refund > 0 && (
                    <span className="ml-1.5 text-success">
                      · estorno {brl(refund, hide)}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <div className="mr-1 text-right">
                  {refund > 0 && (
                    <span className="tabular-nums block text-[11px] text-muted-foreground line-through">
                      {brl(gross, hide)}
                    </span>
                  )}
                  <span className={`tabular-nums font-medium ${paid ? "text-success line-through" : isMeal ? "text-warning" : refund > 0 ? "text-success" : ""}`}>
                    {brl(net, hide)}
                  </span>
                </div>

                {!isMeal && (
                  <button
                    type="button"
                    aria-label={paid ? "Desmarcar compra como paga" : "Marcar compra como paga"}
                    title={paid ? "Desmarcar como paga" : "Marcar como paga (libera valor no limite livre)"}
                    onClick={() => actions.togglePurchasePaid(p.id, month)}
                    className={`rounded p-1.5 transition-colors hover:bg-accent ${
                      paid ? "text-success" : "text-muted-foreground hover:text-success"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                )}

                {!isMeal && (
                  <button
                    type="button"
                    aria-label="Mover compra para Contas"
                    title="Mover para Contas (débito / gasto já pago no mês)"
                    onClick={() => actions.moveToPaidBill(p, month)}
                    className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-primary"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Editar lançamento"
                  title="Editar lançamento"
                  onClick={() => setEditingPurchase(p)}
                  className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  aria-label="Excluir lançamento"
                  title="Excluir lançamento"
                  onClick={() => actions.remove("purchases", p.id)}
                  className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Cartões e Faturas</h1>
          <p className="text-sm text-muted-foreground">Limite, faturas, vale-refeição e compras separadas por cartão.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("purchase")}>
            <Plus className="h-4 w-4" />Nova compra
          </Btn>
        </div>
      </div>

      {/* Cada cartão com seu resumo, ações e compras embutidas */}
      <div className="grid gap-4 lg:grid-cols-2">
        {creditCards.map((c) => {
          const used = usedLimit(data, c.id, month);
          const freeLimit = c.limit - used;
          const nowInv = invoice(data, c.id, month);
          const nextInv = invoice(data, c.id, addMonths(month, 1));
          const paid = isInvoicePaid(c, month, data);
          const cardRefund = cardInvoiceRefundInMonth(c, month);
          const cardPurchases = data.purchases.filter(
            (p) => p.cardId === c.id && purchaseGrossInMonth(p, month) > 0,
          );

          return (
            <CardBox
              key={c.id}
              title={c.name}
              sub={`Fecha dia ${c.closingDay ?? 28} · Vence dia ${c.dueDay}${c.last4 ? ` · •••• ${c.last4}` : ""}`}
              action={
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Estorno na fatura"
                    title={cardRefund > 0 ? `Estorno na fatura: ${brl(cardRefund, hide)}` : "Registrar estorno na fatura"}
                    onClick={() => setRefundCard(c)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                      cardRefund > 0
                        ? "bg-success/15 text-success hover:bg-success/25"
                        : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    <RotateCcw className="h-3 w-3" />
                    {cardRefund > 0 ? `Estorno ${brl(cardRefund, hide)}` : "Estorno"}
                  </button>

                  <button
                    type="button"
                    aria-label={paid ? "Fatura paga" : "Marcar fatura como paga"}
                    title={paid ? "Fatura paga" : "Marcar fatura como paga"}
                    onClick={() => actions.toggleInvoicePaid(c.id, month)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                      paid
                        ? "bg-success/15 text-success hover:bg-success/25"
                        : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{paid ? "Paga" : "Marcar como pago"}</span>
                  </button>

                  <button
                    type="button"
                    aria-label="Editar cartão"
                    title="Editar configurações do cartão"
                    onClick={() => setEditingCard(c)}
                    className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Excluir cartão"
                    title="Excluir cartão"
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
                  <p className={`tabular-nums font-medium ${freeLimit < 0 ? "text-destructive" : "text-success"}`}>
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

              {renderPurchaseList(cardPurchases, false)}
            </CardBox>
          );
        })}

        {mealCards.map((c) => {
          const { available, carryover, spent } = mealAvailableInMonth(data, c, month);
          const cardMeals = data.purchases.filter(
            (p) => p.cardId === c.id && p.month === month,
          );

          return (
            <CardBox
              key={c.id}
              title={c.name}
              sub={`Vale-refeição · Recarga mensal: ${brl(c.limit, hide)}${c.last4 ? ` · •••• ${c.last4}` : ""}`}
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
                    aria-label="Editar cartão"
                    title="Editar configurações do cartão"
                    onClick={() => setEditingCard(c)}
                    className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Excluir cartão"
                    title="Excluir cartão"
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

              {renderPurchaseList(cardMeals, true)}
            </CardBox>
          );
        })}
      </div>

      {creditCards.length === 0 && mealCards.length === 0 && (
        <div className="mt-4">
          <Empty>Nenhum cartão cadastrado.</Empty>
        </div>
      )}

      {creditCards.length > 0 && (
        <div className="mt-4 flex justify-end text-xs text-muted-foreground">
          <span className="tabular-nums">Total das faturas de crédito no mês: {brl(creditTotal, hide)}</span>
        </div>
      )}

      {/* Modal de estorno da fatura */}
      <Modal
        open={!!refundCard}
        onClose={() => setRefundCard(null)}
        title={refundCard ? `Estorno na fatura — ${refundCard.name} (${monthLabel(month)})` : "Estorno na fatura"}
      >
        {refundCard && (
          <form onSubmit={saveInvoiceRefund}>
            <p className="mb-3 text-xs text-muted-foreground">
              Informe o valor estornado para abater direto na fatura do mês e aumentar o limite livre. Use 0 para remover.
            </p>
            <Field label={`Valor do estorno (${sym})`}>
              <input
                name="refundAmount"
                type="number"
                step="0.01"
                min="0"
                defaultValue={fromBrlInput(cardInvoiceRefundInMonth(refundCard, month))}
                className="vn-input"
                required
              />
            </Field>
            <Btn type="submit" className="w-full">
              Aplicar estorno e recalcular
            </Btn>
          </form>
        )}
      </Modal>

      {/* Modal para editar configurações do cartão */}
      <Modal
        open={!!editingCard}
        onClose={() => setEditingCard(null)}
        title={editingCard ? `Editar ${editingCard.name}` : "Editar cartão"}
      >
        {editingCard && (
          <form onSubmit={saveCardEdit}>
            <Field label="Nome do cartão">
              <input name="name" defaultValue={editingCard.name} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label={
                  editingCard.kind === "meal"
                    ? `Recarga mensal (${sym})`
                    : `Limite total (${sym})`
                }
              >
                <input
                  name="limit"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={fromBrlInput(editingCard.limit)}
                  className="vn-input"
                  required
                />
              </Field>
              <Field label="Final do cartão (4 dígitos)">
                <input
                  name="last4"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  defaultValue={editingCard.last4 ?? ""}
                  placeholder="1234"
                  className="vn-input"
                />
              </Field>
            </div>
            {editingCard.kind !== "meal" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Dia de fechamento">
                  <input
                    name="closingDay"
                    type="number"
                    min={1}
                    max={31}
                    defaultValue={editingCard.closingDay ?? 28}
                    className="vn-input"
                  />
                </Field>
                <Field label="Dia de vencimento">
                  <input
                    name="dueDay"
                    type="number"
                    min={1}
                    max={31}
                    defaultValue={editingCard.dueDay ?? 10}
                    className="vn-input"
                  />
                </Field>
              </div>
            )}
            <Btn type="submit" className="w-full">
              Salvar configurações do cartão
            </Btn>
          </form>
        )}
      </Modal>

      {/* Modal para editar compra / gasto */}
      <Modal
        open={!!editingPurchase}
        onClose={() => setEditingPurchase(null)}
        title="Editar lançamento"
      >
        {editingPurchase && (
          <form onSubmit={savePurchaseEdit}>
            <Field label="Cartão">
              <select name="cardId" defaultValue={editingPurchase.cardId} className="vn-input">
                {data.cards.map((c) => (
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
              <Field label={`Valor da parcela / lançamento (${sym})`}>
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