import { createFileRoute } from "@tanstack/react-router";
import { Check, CreditCard, Lock, Pencil, Plus, RotateCcw, Search, SlidersHorizontal, Trash2, Undo2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, CardLimitBar, Empty, Field, Modal } from "@/components/vn/ui";
import {
  computePurchaseCyclePreview,
  hasCycleConfigured,
  isInstallmentRefunded,
  purchaseBaseInvoiceMonth,
  validateDay1To31,
  validateInstallments,
  validatePositiveAmount,
} from "@/lib/card-cycle";
import {
  actions,
  brl,
  cardInvoiceLineItems,
  cardClosingDateInMonth,
  cardInvoiceReconciliation,
  CATEGORIES,
  isInvoiceClosed,
  isInvoicePaid,
  isMealCard,
  isPurchasePaid,
  mealAvailableInMonth,
  monthDiff,
  monthLabel,
  toBrl,
  usedLimit,
  useVn,
  type Card,
  type CardKind,
  type Purchase,
} from "@/lib/vn-store";

export const Route = createFileRoute("/cartoes")({
  head: () => ({ meta: [{ title: "Cartões — VnFinanças" }] }),
  component: () => <Shell title="Cartões"><Page /></Shell>,
});

type CardPatchPayload = {
  name: string;
  kind: CardKind;
  limit: number;
  benefitLimit: number;
  rechargeDay?: number | undefined;
  closingDay?: number | undefined;
  closingDatesByMonth?: Record<string, string> | undefined;dueDay: number;
  last4?: string | undefined;
};

function Page() {
  const { data, month, hide, currency, rate } = useVn();
  const f = useForm();
  const sym = currency === "EUR" ? "€" : "R$";
  const fromBrl = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));
  const sortedCategories = [...CATEGORIES].sort((a, b) => a.localeCompare(b, "pt-BR"));

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [editKind, setEditKind] = useState<CardKind>("credit");
  const [cardError, setCardError] = useState("");
  const [pendingCycleApply, setPendingCycleApply] = useState<{
    cardId: string;
    patch: CardPatchPayload;
  } | null>(null);

  const [adjustingMealCard, setAdjustingMealCard] = useState<Card | null>(null);
  const [mealAdjustError, setMealAdjustError] = useState("");

  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [pCardId, setPCardId] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pAmount, setPAmount] = useState("");
  const [pInstallments, setPInstallments] = useState("1");
  const [pInstallmentValue, setPInstallmentValue] = useState("");
  const [pDate, setPDate] = useState("");
  const [pCategory, setPCategory] = useState("Outros");
  const [pError, setPError] = useState("");
  const [pendingPurchaseSave, setPendingPurchaseSave] = useState<{
    purchaseId: string;
    next: {
      cardId: string;
      desc: string;
      amount: number;
      installments: number;
      purchaseDate: string;
      category: string;
      installmentAmountOverride?: number | undefined;
      preservePaid?: boolean | undefined;
    };
  } | null>(null);

  function openEditCard(card: Card) {
    setCardError("");
    setEditKind(card.kind === "meal" ? "meal" : "credit");
    setEditingCard(card);
  }

  function submitCardEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingCard) return;
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") || "").trim();
    const limitVal = Number(fd.get("limit") || 0);
    const benefitLimitVal = Number(fd.get("benefitLimit") || 0);
    const rechargeDay = Number(fd.get("rechargeDay") || 1);
    const closingDay = Number(fd.get("closingDay") || 28);
    const monthClosingDate = String(fd.get("monthClosingDate") || "").trim();
    const nextClosingDates: Record<string, string> = { ...(editingCard.closingDatesByMonth ?? {}) };
    if (monthClosingDate) nextClosingDates[month] = monthClosingDate;
    else delete nextClosingDates[month];
    const dueDay = Number(fd.get("dueDay") || 10);
    const last4 = String(fd.get("last4") || "").replace(/\D/g, "").slice(0, 4);

    if (!name) return setCardError("Informe o nome do cartão.");

    if (editKind === "meal") {
      const errRec = validateDay1To31(rechargeDay, "Dia da recarga");
      if (errRec) return setCardError(errRec);
      const currentAvail = mealAvailableInMonth(data, editingCard, month).available;
      const nextBenefitLimit = toBrl(Math.max(0, benefitLimitVal || limitVal));
      actions.saveCardEditable(
        editingCard.id,
        {
          name,
          kind: "meal",
          limit: nextBenefitLimit,
          benefitLimit: nextBenefitLimit,
          rechargeDay,
          dueDay: editingCard.dueDay || 10,
          last4,
        },
        {
          preserveCurrentBenefitBalance: editingCard.kind !== "meal" ? currentAvail : undefined,
        },
      );
      setEditingCard(null);
      return;
    }

    const errLim = validatePositiveAmount(limitVal, "Limite total");
    if (errLim) return setCardError(errLim);
    const errClose = validateDay1To31(closingDay, "Dia de fechamento");
    if (errClose) return setCardError(errClose);
    const errDue = validateDay1To31(dueDay, "Dia de vencimento");
    if (errDue) return setCardError(errDue);

    const payload: CardPatchPayload = {
      name,
      kind: "credit",
      limit: toBrl(limitVal),
      benefitLimit: toBrl(Math.max(0, benefitLimitVal)),
      closingDay,
      closingDatesByMonth: nextClosingDates,dueDay,
      last4,
    };

    const wasConfigured = hasCycleConfigured(editingCard);
    const hasLegacyPurchases = data.purchases.some((p) => p.cardId === editingCard.id);

    if (!wasConfigured && hasLegacyPurchases) {
      setPendingCycleApply({ cardId: editingCard.id, patch: payload });
      setEditingCard(null);
      return;
    }

    actions.saveCardEditable(editingCard.id, payload, { recalculateExisting: false });
    setEditingCard(null);
  }

  function submitMealAdjustment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!adjustingMealCard) return;
    const fd = new FormData(e.currentTarget);
    const actualBalance = Number(String(fd.get("actualBalance") || "0").replace(",", "."));
    if (!Number.isFinite(actualBalance) || actualBalance < 0) {
      setMealAdjustError("Informe um saldo válido.");
      return;
    }
    actions.setMealMonthBalance(adjustingMealCard.id, month, toBrl(actualBalance));
    setAdjustingMealCard(null);
  }

  function openEditPurchase(p: Purchase) {
    setPError("");
    setEditingPurchase(p);
    setPCardId(p.cardId);
    setPDesc(p.desc);
    const totalDisp = fromBrl(p.amount);
    const count = Math.max(1, p.installments || 1);
    setPAmount(String(totalDisp));
    setPInstallments(String(count));
    setPInstallmentValue(String(Number((totalDisp / count).toFixed(2))));
    setPDate(p.purchaseDate ?? `${purchaseBaseInvoiceMonth(p)}-01`);
    setPCategory(p.category || "Outros");
  }

  function handleTotalChange(nextTotalStr: string) {
    setPAmount(nextTotalStr);
    const total = Number(nextTotalStr);
    const count = Math.max(1, Number(pInstallments) || 1);
    if (Number.isFinite(total) && total > 0) {
      setPInstallmentValue(String(Number((total / count).toFixed(2))));
    }
  }

  function handleInstallmentsChange(nextCountStr: string) {
    setPInstallments(nextCountStr);
    const count = Math.max(1, Number(nextCountStr) || 1);
    const total = Number(pAmount);
    if (Number.isFinite(total) && total > 0) {
      setPInstallmentValue(String(Number((total / count).toFixed(2))));
    }
  }

  function handleInstallmentValueChange(nextInstValStr: string) {
    setPInstallmentValue(nextInstValStr);
    const instVal = Number(nextInstValStr);
    const count = Math.max(1, Number(pInstallments) || 1);
    if (Number.isFinite(instVal) && instVal > 0) {
      setPAmount(String(Number((instVal * count).toFixed(2))));
    }
  }

  function submitPurchaseEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingPurchase) return;
    const count = Number(pInstallments);
    const total = Number(pAmount);
    const instOverride = Number(pInstallmentValue);

    if (!pDesc.trim()) return setPError("Informe a descrição.");
    const errInst = validateInstallments(count);
    if (errInst) return setPError(errInst);
    const errTotal = validatePositiveAmount(total, "Valor total");
    if (errTotal) return setPError(errTotal);

    const nextPayload = {
      cardId: pCardId || editingPurchase.cardId,
      desc: pDesc.trim(),
      amount: toBrl(total),
      installments: count,
      purchaseDate: pDate || `${month}-01`,
      category: pCategory,
      installmentAmountOverride: Number.isFinite(instOverride) && instOverride > 0 ? toBrl(instOverride) : toBrl(total / count),
      preservePaid: true,
    };

    const hadPaid = Object.values(editingPurchase.paidMonths ?? {}).some(Boolean);
    const prevDate = editingPurchase.purchaseDate ?? `${purchaseBaseInvoiceMonth(editingPurchase)}-01`;
    const changedTerms =
      count !== editingPurchase.installments ||
      Math.abs(toBrl(total) - editingPurchase.amount) > 0.01 ||
      nextPayload.purchaseDate !== prevDate ||
      nextPayload.cardId !== editingPurchase.cardId;

    if (hadPaid && changedTerms) {
      setPendingPurchaseSave({ purchaseId: editingPurchase.id, next: nextPayload });
      setEditingPurchase(null);
      return;
    }

    actions.updatePurchaseEditable(editingPurchase.id, nextPayload);
    setEditingPurchase(null);
  }

  const previewCard = data.cards.find((c) => c.id === pCardId);
  const previewIsMeal = previewCard?.kind === "meal";
  const editPreview = previewCard && !previewIsMeal && editingPurchase
    ? computePurchaseCyclePreview(previewCard, pDate || `${month}-01`, month)
    : null;

  const q = search.trim().toLowerCase();

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Cartões</h1>
          <p className="text-[13.5px] text-slate-300">Crédito, benefícios recarregáveis e compras de {monthLabel(month)}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("card")}><Plus className="h-4 w-4" />Novo cartão</Btn>
          <Btn variant="secondary" onClick={() => f.open("purchase")}><Plus className="h-4 w-4" />Nova compra</Btn>
        </div>
      </div>

      <div className="mb-4 grid gap-3 rounded-2xl border border-border bg-card/60 p-3 sm:grid-cols-2">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar compra..." className="vn-input pl-9" />
        </label>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="vn-input">
          <option value="all">Todas as categorias</option>
          {sortedCategories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {data.cards.length === 0 ? (
        <CardBox title="Cartões"><Empty>Nenhum cartão cadastrado.</Empty></CardBox>
      ) : (
        <div className="space-y-4">
          {data.cards.map((c) => {
            const meal = isMealCard(data, c.id);
            const used = usedLimit(data, c.id, month);
            const pct = c.limit > 0 ? Math.round((used / c.limit) * 100) : 0;
            const recon = cardInvoiceReconciliation(data, c.id, month);
            const paid = isInvoicePaid(c, month, data);
            const closed = isInvoiceClosed(c, month);
            const mealInfo = mealAvailableInMonth(data, c, month);
            const mealPct = mealInfo.budget > 0 ? Math.min(100, Math.round((mealInfo.spent / mealInfo.budget) * 100)) : 0;
            const mealAlert = mealInfo.budget > 0 && (mealInfo.spent / mealInfo.budget) > 0.9;

            const creditLines = meal
              ? []
              : cardInvoiceLineItems(data, c.id, month).filter((line) => {
                  const p = line.purchase;
                  if (q && !p.desc.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
                  if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
                  return true;
                });

            const mealPurchases = meal
              ? data.purchases.filter((p) => {
                  if (p.cardId !== c.id) return false;
                  if (q && !p.desc.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
                  if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
                  const isRefundedHere = isInstallmentRefunded(p, month);
                  const isOriginCycle = purchaseBaseInvoiceMonth(p) === month;
                  return isOriginCycle || (isRefundedHere && isOriginCycle) || p.month === month;
                })
              : [];

            const hasRows = meal ? mealPurchases.length > 0 : creditLines.length > 0;

            return (
              <CardBox
                key={c.id}
                title={c.name}
                sub={
                  meal
                    ? `Benefício/Refeição · Recarga ${brl(mealInfo.recharge, hide)} dia ${c.rechargeDay ?? 1} · Sem fatura`
                    : `Crédito · Fechamento ${cardClosingDateInMonth(c, month) ? cardClosingDateInMonth(c, month)!.split("-").reverse().join("/") : `dia ${c.closingDay}`} · Vencimento dia ${c.dueDay}${hasCycleConfigured(c) ? "" : " (sem ciclo definido)"}`
                }
                icon={<CreditCard className="h-4 w-4" />}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    {meal && (
                      <Btn variant="ghost" onClick={() => { setMealAdjustError(""); setAdjustingMealCard(c); }}>
                        <SlidersHorizontal className="h-3.5 w-3.5" />Ajustar saldo
                      </Btn>
                    )}
                    <Btn variant="ghost" onClick={() => openEditCard(c)}>
                      <Pencil className="h-3.5 w-3.5" />Editar cartão
                    </Btn>
                    {!meal && (
                      <>
                        <button
                          type="button"
                          onClick={() => actions.toggleInvoiceClosed(c.id, month)}
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium ${
                            closed ? "bg-amber-500/15 text-amber-300" : "bg-muted text-slate-200 hover:bg-accent"
                          }`}
                        >
                          <Lock className="h-3.5 w-3.5" />
                          {closed ? "Fatura fechada" : "Fechar fatura"}
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.toggleInvoicePaid(c.id, month)}
                          className={`min-h-11 rounded-full px-3 py-1 text-[12px] font-medium ${
                            paid ? "bg-success/15 text-success" : "bg-muted text-slate-200 hover:bg-accent"
                          }`}
                        >
                          {paid ? "Fatura paga" : "Marcar fatura paga"}
                        </button>
                      </>
                    )}
                  </div>
                }
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-300">
                  {meal ? (
                    <span>
                      Saldo: <strong className="tabular-nums text-success">{brl(mealInfo.available, hide)}</strong>
                      {" · "}Gasto no mês: <strong className="tabular-nums text-warning">{brl(mealInfo.spent, hide)}</strong>
                    </span>
                  ) : (
                    <span>
                      Fatura do ciclo: <strong className="tabular-nums text-warning">{brl(recon.invoiceTotal, hide)}</strong>
                      {" · "}Soma dos itens: <strong className="tabular-nums text-slate-100">{brl(recon.itemsSum, hide)}</strong>
                      {paid && (
                        <>
                          {" · "}Pago: <strong className="tabular-nums text-success">{brl(recon.paidAmount, hide)}</strong>
                        </>
                      )}
                      <span className="ml-2 text-xs text-slate-400">
                        ({recon.difference === 0 ? "sem diferença" : `dif. ${brl(recon.difference, hide)} · ${recon.differenceReason}`})
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => actions.remove("cards", c.id)}
                    className="inline-flex min-h-11 items-center gap-1 px-2 text-slate-300 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />Remover cartão
                  </button>
                </div>

                {meal ? (
                  <div className="space-y-1.5">
                    <CardLimitBar
                      usedLabel={brl(mealInfo.spent, hide)}
                      limitLabel={brl(mealInfo.budget, hide)}
                      pct={mealPct}
                    />
                    {mealAlert && (
                      <p className="text-[12px] font-medium text-destructive">
                        Alerta: gasto do mês ultrapassou 90% da recarga + saldo disponível.
                      </p>
                    )}
                  </div>
                ) : (
                  c.limit > 0 && (
                    <CardLimitBar usedLabel={brl(used, hide)} limitLabel={brl(c.limit, hide)} pct={pct} />
                  )
                )}

                {!hasRows ? (
                  <div className="mt-3"><Empty>Nenhuma compra neste ciclo/filtro.</Empty></div>
                ) : meal ? (
                  <ul className="mt-3 divide-y divide-border">
                    {mealPurchases.map((p) => {
                      const refundedFull = Boolean(p.refunded);
                      const refundedInst = isInstallmentRefunded(p, month);
                      const isEstornada = refundedFull || refundedInst;
                      return (
                        <li
                          key={p.id}
                          className={`flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm ${isEstornada ? "opacity-70" : ""}`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate font-medium text-foreground">{p.desc}</p>
                              {isEstornada && (
                                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[12px] font-medium text-amber-300">
                                  Estornada
                                </span>
                              )}
                            </div>
                            <p className="text-[13px] text-slate-300">
                              {p.category}
                              {p.purchaseDate ? ` · compra ${p.purchaseDate}` : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="tabular-nums mr-1 font-medium">{brl(p.amount, hide)}</span>
                            <button
                              type="button"
                              aria-label="Excluir compra"
                              onClick={() => actions.remove("purchases", p.id)}
                              className="grid h-11 w-11 place-items-center rounded text-slate-300 hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <ul className="mt-3 divide-y divide-border">
                    {creditLines.map((line) => {
                      const p = line.purchase;
                      const isSubscription = Boolean(p.recurring);
                      const refundedFull = Boolean(p.refunded);
                      const refundedInst = isInstallmentRefunded(p, month);
                      const isEstornada = !isSubscription && (refundedFull || refundedInst || line.refundAmount > 0);
                      const checked = paid || isPurchasePaid(p, month);
                      const instNum = p.recurring ? 0 : monthDiff(purchaseBaseInvoiceMonth(p), month) + 1;

                      return (
                        <li
                          key={line.id}
                          className={`flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm ${isEstornada ? "opacity-70" : checked ? "opacity-80" : ""}`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate font-medium text-foreground">{p.desc}</p>
                              {line.isProjected && !paid && (
                                <span className="rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-[11.5px] font-medium text-sky-300">
                                  Assinatura prevista
                                </span>
                              )}
                              {line.missingConfirmedInClosedMonth && (
                                <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11.5px] font-medium text-amber-300">
                                  prevista sem cobrança localizada
                                </span>
                              )}
                              {isEstornada && (
                                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[12px] font-medium text-amber-300">
                                  Estornada
                                </span>
                              )}
                            </div>
                            <p className="text-[13px] text-slate-300">
                              {p.category}
                              {p.purchaseDate ? ` · compra ${p.purchaseDate}` : ""}
                              {p.recurring
                                ? " · mensal"
                                : p.installments > 1
                                  ? ` · parcela ${instNum}/${p.installments} · total ${brl(p.amount, hide)}`
                                  : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="tabular-nums mr-1 font-medium">{brl(line.amount, hide)}</span>

                            {!isEstornada && (
                              <button
                                type="button"
                                onClick={() => actions.togglePurchasePaid(p.id, month)}
                                className={`min-h-11 rounded-full px-3 py-1 text-[12px] font-medium ${
                                  checked ? "bg-success/15 text-success" : "bg-muted text-slate-200 hover:bg-accent"
                                }`}
                              >
                                {checked ? <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" />Conferida</span> : "Conferir"}
                              </button>
                            )}

                            <button
                              type="button"
                              title={isSubscription ? "Editar assinatura" : "Editar compra e parcelas"}
                              aria-label={isSubscription ? "Editar assinatura" : "Editar compra e parcelas"}
                              onClick={() => openEditPurchase(p)}
                              className="grid h-11 w-11 place-items-center rounded text-slate-300 hover:bg-accent"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>

                            {isSubscription ? (
                              <button
                                type="button"
                                onClick={() => actions.remove("purchases", p.id)}
                                className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border px-3 py-1 text-[12px] text-slate-200 hover:bg-accent hover:text-destructive"
                              >
                                Encerrar assinatura
                              </button>
                            ) : isEstornada ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (line.refundAmount > 0) actions.setPurchaseRefund(p.id, month, 0);
                                  else actions.togglePurchaseRefund(p.id, refundedFull ? undefined : month);
                                }}
                                className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[12px] text-slate-200 hover:bg-accent"
                              >
                                <Undo2 className="h-3.5 w-3.5" />Desfazer estorno
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => actions.togglePurchaseRefund(p.id, p.installments > 1 ? month : undefined)}
                                className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[12px] text-amber-300 hover:bg-accent"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />Estornar
                              </button>
                            )}

                            <button
                              type="button"
                              aria-label={isSubscription ? "Excluir assinatura" : "Excluir compra"}
                              onClick={() => actions.remove("purchases", p.id)}
                              className="grid h-11 w-11 place-items-center rounded text-slate-300 hover:text-destructive"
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
            );
          })}
        </div>
      )}

      <Modal open={!!editingCard} onClose={() => setEditingCard(null)} title="Editar cartão">
        {editingCard && (
          <form onSubmit={submitCardEdit}>
            {cardError && (
              <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">
                {cardError}
              </div>
            )}
            <Field label="Nome do cartão">
              <input name="name" defaultValue={editingCard.name} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Tipo">
                <select value={editKind} onChange={(e) => setEditKind(e.target.value === "meal" ? "meal" : "credit")} className="vn-input">
                  <option value="credit">Crédito</option>
                  <option value="meal">Benefício/Refeição</option>
                </select>
              </Field>
              <Field label="Final">
                <input name="last4" maxLength={4} defaultValue={editingCard.last4 ?? ""} className="vn-input" />
              </Field>
            </div>

            {editKind === "meal" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Recarga mensal (${sym})`}>
                  <input
                    name="benefitLimit"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={fromBrl(editingCard.benefitLimit ?? editingCard.limit)}
                    className="vn-input"
                    required
                  />
                </Field>
                <Field label="Dia da recarga (1–31)">
                  <input name="rechargeDay" type="number" min={1} max={31} defaultValue={editingCard.rechargeDay ?? 1} className="vn-input" required />
                </Field>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={`Limite total (${sym})`}>
                    <input name="limit" type="number" step="0.01" min="0.01" defaultValue={fromBrl(editingCard.limit)} className="vn-input" required />
                  </Field>
                  <Field label={`Reserva benefício (${sym})`}>
                    <input name="benefitLimit" type="number" step="0.01" min="0" defaultValue={fromBrl(editingCard.benefitLimit ?? 0)} className="vn-input" />
                  </Field>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Fechamento (1–31)">
                    <input name="closingDay" type="number" min={1} max={31} defaultValue={editingCard.closingDay || 28} className="vn-input" required />
                  </Field>
                  <Field label="Mês fechamento">
                    <input name="closingMonth" type="month" defaultValue={editingCard.closingMonth ?? ""} className="vn-input" />
                  </Field>
                  <Field label="Vencimento (1–31)">
                    <input name="dueDay" type="number" min={1} max={31} defaultValue={editingCard.dueDay || 10} className="vn-input" required />
                  </Field>
                </div>
              </>
            )}

            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setEditingCard(null)} className="flex-1">Cancelar</Btn>
              <Btn type="submit" className="flex-1">Salvar cartão</Btn>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!adjustingMealCard} onClose={() => setAdjustingMealCard(null)} title="Ajustar saldo do benefício">
        {adjustingMealCard && (
          <form onSubmit={submitMealAdjustment}>
            {mealAdjustError && (
              <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">
                {mealAdjustError}
              </div>
            )}
            <p className="mb-3 text-[13px] text-slate-300">
              Saldo calculado em {monthLabel(month)}:{" "}
              <strong className="text-success">{brl(mealAvailableInMonth(data, adjustingMealCard, month).available, hide)}</strong>.
            </p>
            <Field label={`Saldo real no app (${sym})`}>
              <input
                name="actualBalance"
                type="number"
                step="0.01"
                min="0"
                defaultValue={fromBrl(mealAvailableInMonth(data, adjustingMealCard, month).available)}
                className="vn-input"
                required
              />
            </Field>
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setAdjustingMealCard(null)} className="flex-1">Cancelar</Btn>
              <Btn type="submit" className="flex-1">Salvar ajuste</Btn>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!pendingCycleApply} onClose={() => setPendingCycleApply(null)} title="Aplicar fechamento e vencimento">
        {pendingCycleApply && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-200">
              Este cartão tinha compras anteriores sem fechamento definido. Deseja recalcular as faturas existentes ou aplicar só daqui para frente?
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Btn
                type="button"
                variant="ghost"
                className="flex-1"
                onClick={() => {
                  actions.saveCardEditable(pendingCycleApply.cardId, pendingCycleApply.patch, { recalculateExisting: false });
                  setPendingCycleApply(null);
                }}
              >
                Só daqui para frente
              </Btn>
              <Btn
                type="button"
                className="flex-1"
                onClick={() => {
                  actions.saveCardEditable(pendingCycleApply.cardId, pendingCycleApply.patch, { recalculateExisting: true });
                  setPendingCycleApply(null);
                }}
              >
                Recalcular faturas existentes
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!editingPurchase} onClose={() => setEditingPurchase(null)} title="Editar compra e parcelas">
        {editingPurchase && (
          <form onSubmit={submitPurchaseEdit}>
            {pError && (
              <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">
                {pError}
              </div>
            )}
            <Field label="Descrição">
              <input value={pDesc} onChange={(e) => setPDesc(e.target.value)} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Cartão">
                <select value={pCardId} onChange={(e) => setPCardId(e.target.value)} className="vn-input">
                  {data.cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Categoria">
                <select value={pCategory} onChange={(e) => setPCategory(e.target.value)} className="vn-input">
                  {sortedCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label={`Total (${sym})`}>
                <input type="number" step="0.01" min="0.01" value={pAmount} onChange={(e) => handleTotalChange(e.target.value)} className="vn-input" required />
              </Field>
              <Field label="Parcelas">
                <input type="number" min={1} max={120} disabled={previewIsMeal} value={previewIsMeal ? 1 : pInstallments} onChange={(e) => handleInstallmentsChange(e.target.value)} className="vn-input" required />
              </Field>
              <Field label={`Parcela (${sym})`}>
                <input type="number" step="0.01" min="0.01" disabled={previewIsMeal} value={previewIsMeal ? pAmount : pInstallmentValue} onChange={(e) => handleInstallmentValueChange(e.target.value)} className="vn-input" required />
              </Field>
            </div>
            <Field label="Data da compra">
              <input type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} className="vn-input" required />
            </Field>
            {editPreview && (
              <div className="mb-4 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-[13px] text-slate-100">
                Esta compra fecha em{" "}
                <strong>
                  {String(editPreview.closingDay).padStart(2, "0")}/{editPreview.closingMonth.slice(5, 7)}
                </strong>{" "}
                e entra na fatura de <strong>{editPreview.invoiceLabel}</strong>, vencimento dia{" "}
                <strong>{editPreview.dueDay}</strong>.
              </div>
            )}
            <div className="flex gap-2">
              <Btn type="button" variant="ghost" onClick={() => setEditingPurchase(null)} className="flex-1">Cancelar</Btn>
              <Btn type="submit" className="flex-1">Salvar compra</Btn>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!pendingPurchaseSave} onClose={() => setPendingPurchaseSave(null)} title="Parcelas já conferidas">
        {pendingPurchaseSave && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-200">
              Esta compra possui parcelas pagas/conferidas. Deseja recalcular mantendo o histórico conferido ou zerar as marcações?
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Btn
                type="button"
                variant="ghost"
                className="flex-1"
                onClick={() => {
                  actions.updatePurchaseEditable(pendingPurchaseSave.purchaseId, {
                    ...pendingPurchaseSave.next,
                    preservePaid: false,
                  });
                  setPendingPurchaseSave(null);
                }}
              >
                Recalcular e limpar conferidas
              </Btn>
              <Btn
                type="button"
                className="flex-1"
                onClick={() => {
                  actions.updatePurchaseEditable(pendingPurchaseSave.purchaseId, {
                    ...pendingPurchaseSave.next,
                    preservePaid: true,
                  });
                  setPendingPurchaseSave(null);
                }}
              >
                Manter conferidas
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      {f.modal}
    </>
  );
}
