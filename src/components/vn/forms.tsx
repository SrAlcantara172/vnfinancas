import { useEffect, useState, type FormEvent } from "react";
import { computePurchaseCyclePreview, validateDay1To31, validateInstallments, validatePositiveAmount } from "@/lib/card-cycle";
import { actions, CATEGORIES, INVESTMENT_KINDS, toBrl, uid, useVn, type CardKind } from "@/lib/vn-store";
import { Btn, Field, Modal } from "./ui";

export type FormKind = "income" | "bill" | "transfer" | "purchase" | "card" | "investment" | "wish";

const SORTED_CATEGORIES = [...CATEGORIES].sort((a, b) => a.localeCompare(b, "pt-BR"));

const TITLES: Record<FormKind, string> = {
  income: "Nova renda",
  bill: "Nova conta ou assinatura",
  transfer: "Nova transferência",
  purchase: "Nova compra",
  card: "Novo cartão",
  investment: "Novo aporte",
  wish: "Novo desejo",
};

function suggestCategory(desc: string): string {
  const t = desc.toLowerCase();
  if (/mercado|supermercado|padaria|a[çc]ougue|ifood|lanche|restaurante|caf[ée]/.test(t)) return "Alimentação";
  if (/aluguel|condom[ií]nio|luz|energia|água|agua|gás|gas|iptu|reforma|pvc/.test(t)) return "Moradia";
  if (/uber|99|ônibus|onibus|metr[ôo]|combust[ií]vel|gasolina|ped[áa]gio|estacionamento|claro/.test(t)) return "Transporte";
  if (/netflix|spotify|disney|prime|youtube|assinatura|tv|internet|fibra/.test(t)) return "Assinaturas";
  if (/empr[ée]stimo|financiamento|parcela|nubank|cr[ée]dito/.test(t)) return "Empréstimo";
  if (/farm[áa]cia|m[ée]dico|consulta|exame|dentista|sa[úu]de/.test(t)) return "Saúde";
  if (/faculdade|curso|livro|anhanguera|idiomas|ingl[êe]s/.test(t)) return "Educação";
  if (/cinema|jogo|steam|bar|show|viagem|lazer/.test(t)) return "Lazer";
  return "";
}

function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function EntryModal({ kind, onClose }: { kind: FormKind | null; onClose: () => void }) {
  const { data, month, currency } = useVn();
  const sym = currency === "EUR" ? "€" : "R$";

  const [desc, setDesc] = useState("");
  const [person, setPerson] = useState("");
  const [category, setCategory] = useState("");
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [amount, setAmount] = useState("");
  const [installments, setInstallments] = useState(1);
  const [dateVal, setDateVal] = useState(todayIso());
  const [monthVal, setMonthVal] = useState(month);
  const [recurring, setRecurring] = useState(false);
  const [doneOrPaid, setDoneOrPaid] = useState(false);
  const [cardId, setCardId] = useState("");
  const [cardKind, setCardKind] = useState<CardKind>("credit");
  const [note, setNote] = useState("");
  const [invKind, setInvKind] = useState("Caixinha");
  const [savedAmount, setSavedAmount] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!kind) return;
    setDesc("");
    setPerson("");
    setCategory("");
    setCategoryTouched(false);
    setAmount("");
    setSavedAmount("");
    setInstallments(1);
    setDateVal(todayIso());
    setMonthVal(month);
    setRecurring(false);
    setDoneOrPaid(false);
    setCardId(data.cards[0]?.id ?? "");
    setCardKind("credit");
    setNote("");
    setInvKind("Caixinha");
    setErrorMsg("");
  }, [kind, month, data.cards]);

  function handleDescChange(nextDesc: string) {
    setDesc(nextDesc);
    if (!categoryTouched && nextDesc.trim().length >= 3) {
      const suggested = suggestCategory(nextDesc);
      if (suggested) setCategory(suggested);
    }
  }

  const selectedCard = data.cards.find((c) => c.id === (cardId || data.cards[0]?.id));
  const selectedIsMeal = selectedCard?.kind === "meal";
  const purchasePreview =
    kind === "purchase" && selectedCard && !selectedIsMeal
      ? computePurchaseCyclePreview(selectedCard, dateVal || `${monthVal || month}-01`, monthVal || month)
      : null;

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!kind) return;
    setErrorMsg("");

    const parsedAmount = Number(String(amount).replace(",", "."));
    if (kind === "bill" && !category) {
      setErrorMsg("Escolha uma categoria ou digite uma descrição que permita sugerir.");
      return;
    }
    if (kind === "transfer" && !person.trim()) {
      setErrorMsg("Informe para quem é a transferência.");
      return;
    }
    const errAmt = validatePositiveAmount(parsedAmount, kind === "card" ? (cardKind === "meal" ? "Recarga mensal" : "Limite") : "Valor");
    if (errAmt) {
      setErrorMsg(errAmt);
      return;
    }
    if (kind === "bill" || kind === "transfer" || kind === "purchase") {
      const errInst = validateInstallments(recurring ? 1 : installments);
      if (errInst) {
        setErrorMsg(errInst);
        return;
      }
    }

    if (kind === "income") {
      actions.add("incomes", { id: uid(), desc: desc.trim(), amount: toBrl(parsedAmount), month: monthVal || month, recurring });
    } else if (kind === "bill") {
      const due = dateVal || todayIso();
      const dueMonth = due.slice(0, 7) || month;
      actions.add("bills", {
        id: uid(),
        desc: desc.trim(),
        amount: toBrl(parsedAmount),
        category,
        due,
        paid: doneOrPaid,
        installments: recurring ? 1 : Math.min(120, Math.max(1, installments)),
        recurring,
        paidMonths: doneOrPaid ? { [dueMonth]: true } : {},
        discountsByMonth: {},
      });
    } else if (kind === "transfer") {
      const date = dateVal || todayIso();
      const targetMonth = date.slice(0, 7) || month;
      actions.add("transfers", {
        id: uid(),
        person: person.trim(),
        desc: desc.trim() || person.trim(),
        category: category || "Outros",
        amount: toBrl(parsedAmount),
        date,
        done: doneOrPaid,
        installments: recurring ? 1 : Math.min(120, Math.max(1, installments)),
        recurring,
        paidMonths: doneOrPaid ? { [targetMonth]: true } : {},
        discountsByMonth: {},
      });
    } else if (kind === "purchase") {
      const chosenCard = data.cards.find((c) => c.id === (cardId || data.cards[0]?.id));
      if (!chosenCard) {
        setErrorMsg("Cadastre um cartão antes de lançar uma compra.");
        return;
      }
      const pDate = dateVal || todayIso();
      const preview =
        chosenCard.kind === "meal"
          ? null
          : computePurchaseCyclePreview(chosenCard, pDate, monthVal || month);
      const targetMonth = preview?.invoiceMonth ?? (pDate.slice(0, 7) || month);
      actions.add("purchases", {
        id: uid(),
        cardId: chosenCard.id,
        desc: desc.trim(),
        amount: toBrl(parsedAmount),
        installments: chosenCard.kind === "meal" || recurring ? 1 : Math.min(120, Math.max(1, installments)),
        month: targetMonth,
        purchaseDate: pDate,
        cycleMonth: targetMonth,
        category: category || "Outros",
        recurring: chosenCard.kind === "meal" ? false : recurring,
        refunded: false,
        refundedInstallments: {},
        installmentOverrides: {},
        paidMonths: {},
        refundsByMonth: {},
      });
    } else if (kind === "card") {
      const fd = new FormData(e.currentTarget);
      const last4 = String(fd.get("last4") || "").replace(/\D/g, "").slice(0, 4);
      if (cardKind === "meal") {
        const rechargeDay = Number(fd.get("rechargeDay") || 1);
        const errRec = validateDay1To31(rechargeDay, "Dia da recarga");
        if (errRec) return setErrorMsg(errRec);
        actions.add("cards", {
          id: uid(),
          name: desc.trim(),
          limit: toBrl(parsedAmount),
          benefitLimit: toBrl(parsedAmount),
          rechargeDay,
          dueDay: 10,
          closingDay: 28,
          cycleConfigured: false,
          last4,
          kind: "meal",
          paidInvoices: {},
          mealAdjustmentsByMonth: {},
          invoiceRefundsByMonth: {},
        });
      } else {
        const closingDay = Number(fd.get("closingDay"));
        const dueDay = Number(fd.get("dueDay"));
        const errClose = validateDay1To31(closingDay, "Dia de fechamento");
        if (errClose) return setErrorMsg(errClose);
        const errDue = validateDay1To31(dueDay, "Dia de vencimento");
        if (errDue) return setErrorMsg(errDue);
        actions.add("cards", {
          id: uid(),
          name: desc.trim(),
          limit: toBrl(parsedAmount),
          benefitLimit: 0,
          dueDay,
          closingDay,
          cycleConfigured: true,
          last4,
          kind: "credit",
          paidInvoices: {},
          mealAdjustmentsByMonth: {},
          invoiceRefundsByMonth: {},
        });
      }
    } else if (kind === "investment") {
      actions.add("investments", {
        id: uid(),
        name: desc.trim(),
        kind: invKind,
        amount: toBrl(parsedAmount),
        month: monthVal || month,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
    } else if (kind === "wish") {
      const saved = Math.max(0, Number(String(savedAmount).replace(",", ".")) || 0);
      actions.add("wishes", {
        id: uid(),
        title: desc.trim(),
        targetAmount: toBrl(parsedAmount),
        savedAmount: toBrl(saved),
        category: category || "Outros",
        completed: saved >= parsedAmount,
      });
    }
    onClose();
  }

  return (
    <Modal open={!!kind} onClose={onClose} title={kind ? TITLES[kind] : "Novo lançamento"}>
      {kind && (
        <form onSubmit={handleSubmit}>
          {errorMsg && (
            <div role="alert" className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">
              {errorMsg}
            </div>
          )}

          {kind === "transfer" && (
            <Field label="Pessoa">
              <input value={person} onChange={(e) => setPerson(e.target.value)} className="vn-input" required />
            </Field>
          )}

          <Field label={kind === "card" ? "Nome do cartão" : "Descrição"}>
            <input value={desc} onChange={(e) => handleDescChange(e.target.value)} className="vn-input" required />
          </Field>

          {kind === "card" && (
            <Field label="Tipo">
              <select value={cardKind} onChange={(e) => setCardKind(e.target.value === "meal" ? "meal" : "credit")} className="vn-input">
                <option value="credit">Crédito</option>
                <option value="meal">Benefício/Refeição</option>
              </select>
            </Field>
          )}

          {(kind === "bill" || kind === "transfer" || kind === "purchase" || kind === "wish") && (
            <Field label={kind === "bill" ? "Categoria (obrigatória ou sugerida)" : "Categoria"}>
              <select
                value={category}
                required={kind === "bill"}
                onChange={(e) => {
                  setCategoryTouched(true);
                  setCategory(e.target.value);
                }}
                className="vn-input"
              >
                <option value="" disabled>
                  Selecione uma categoria
                </option>
                {SORTED_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {kind === "purchase" && (
            <Field label="Cartão">
              <select value={cardId} onChange={(e) => setCardId(e.target.value)} className="vn-input">
                {data.cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.kind === "meal" ? "(Benefício)" : "(Crédito)"}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label={
                kind === "wish"
                  ? `Meta (${sym})`
                  : kind === "card"
                    ? cardKind === "meal"
                      ? `Recarga mensal (${sym})`
                      : `Limite (${sym})`
                    : `Valor (${sym})`
              }
            >
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="vn-input tabular-nums"
                required
              />
            </Field>
            {(kind === "bill" || kind === "transfer" || (kind === "purchase" && !selectedIsMeal)) && (
              <Field label="Parcelas">
                <input
                  type="number"
                  min={1}
                  max={120}
                  disabled={recurring}
                  value={recurring ? 1 : installments}
                  onChange={(e) => setInstallments(Math.max(1, Number(e.target.value) || 1))}
                  className="vn-input tabular-nums"
                />
              </Field>
            )}
            {kind === "wish" && (
              <Field label={`Já guardado (${sym})`}>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={savedAmount}
                  onChange={(e) => setSavedAmount(e.target.value)}
                  className="vn-input tabular-nums"
                />
              </Field>
            )}
            {kind === "investment" && (
              <Field label="Tipo">
                <select value={invKind} onChange={(e) => setInvKind(e.target.value)} className="vn-input">
                  {INVESTMENT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          {(kind === "bill" || kind === "transfer" || kind === "purchase") && (
            <Field label={kind === "purchase" ? "Data da compra" : "Vencimento"}>
              <input type="date" value={dateVal} onChange={(e) => setDateVal(e.target.value)} className="vn-input" required />
            </Field>
          )}

          {kind === "purchase" && selectedIsMeal && (
            <div className="mb-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-200">
              Compra no benefício: não gera fatura a pagar nem afeta saldo livre ou conta.
            </div>
          )}

          {kind === "purchase" && purchasePreview && (
            <div className="mb-3 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-[13px] text-slate-100">
              Esta compra fecha em{" "}
              <strong>
                {String(purchasePreview.closingDay).padStart(2, "0")}/{purchasePreview.closingMonth.slice(5, 7)}
              </strong>{" "}
              e entra na fatura de <strong>{purchasePreview.invoiceLabel}</strong>, vencimento dia{" "}
              <strong>{purchasePreview.dueDay}</strong>.
              {purchasePreview.usesLegacyFallback && (
                <span className="mt-0.5 block text-[12px] text-slate-300">
                  Cartão sem fechamento configurado: mantendo mês atual até você preencher fechamento e vencimento.
                </span>
              )}
            </div>
          )}

          {(kind === "income" || kind === "investment") && (
            <Field label="Mês">
              <input type="month" value={monthVal} onChange={(e) => setMonthVal(e.target.value)} className="vn-input" required />
            </Field>
          )}

          {kind === "investment" && (
            <Field label="Observação">
              <input value={note} onChange={(e) => setNote(e.target.value)} className="vn-input" />
            </Field>
          )}

          {kind === "card" && cardKind === "meal" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Final">
                <input name="last4" maxLength={4} className="vn-input" />
              </Field>
              <Field label="Dia da recarga (1–31)">
                <input name="rechargeDay" type="number" min={1} max={31} defaultValue={1} className="vn-input" required />
              </Field>
            </div>
          )}

          {kind === "card" && cardKind === "credit" && (
            <div className="grid grid-cols-3 gap-3">
              <Field label="Final">
                <input name="last4" maxLength={4} className="vn-input" />
              </Field>
              <Field label="Fechamento">
                <input name="closingDay" type="number" min={1} max={31} defaultValue={28} className="vn-input" required />
              </Field>
              <Field label="Vencimento">
                <input name="dueDay" type="number" min={1} max={31} defaultValue={10} className="vn-input" required />
              </Field>
            </div>
          )}

          {(kind === "income" || kind === "bill" || kind === "transfer" || (kind === "purchase" && !selectedIsMeal)) && (
            <label className="mb-3 flex items-center gap-2 text-[13.5px] text-slate-200">
              <input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} className="accent-primary" />
              Repetir todo mês (mensal)
            </label>
          )}

          {(kind === "bill" || kind === "transfer") && (
            <label className="mb-4 flex items-center gap-2 text-[13.5px] text-slate-200">
              <input type="checkbox" checked={doneOrPaid} onChange={(e) => setDoneOrPaid(e.target.checked)} className="accent-primary" />
              {kind === "transfer" ? "Enviada neste mês" : "Paga neste mês"}
            </label>
          )}

          <div className="flex gap-2">
            <Btn type="button" variant="ghost" onClick={onClose} className="flex-1">
              Cancelar
            </Btn>
            <Btn type="submit" className="flex-1">
              Salvar
            </Btn>
          </div>
        </form>
      )}
    </Modal>
  );
}