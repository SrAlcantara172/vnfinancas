import { useEffect, useState, type FormEvent } from "react";
import { actions, addMonths, CATEGORIES, INVESTMENT_KINDS, shortMonthLabel, toBrl, uid, useVn, type CardKind } from "@/lib/vn-store";
import { Btn, Field, Modal } from "./ui";

export type FormKind = "income" | "bill" | "transfer" | "purchase" | "card" | "investment" | "wish";

const TITLES: Record<FormKind, string> = {
  income: "Nova renda",
  bill: "Nova conta ou assinatura",
  transfer: "Nova transferência",
  purchase: "Nova compra",
  card: "Novo cartão",
  investment: "Novo aporte",
  wish: "Novo desejo",
};

function formatCurrencyInput(digits: string, sym: string): string {
  const cleaned = digits.replace(/\D/g, "");
  const num = Number(cleaned || "0") / 100;
  return `${sym} ${num.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function parseCurrencyInput(formatted: string): number {
  const cleaned = formatted.replace(/\D/g, "");
  return Number(cleaned || "0") / 100;
}

function suggestCategory(desc: string): string {
  const t = desc.toLowerCase();
  if (/mercado|supermercado|padaria|a[çc]ougue|ifood|lanche|restaurante|caf[ée]/.test(t)) return "Alimentação";
  if (/aluguel|condom[ií]nio|luz|energia|água|agua|gás|gas|iptu|reforma|pvc/.test(t)) return "Moradia";
  if (/uber|99|ônibus|onibus|metr[ôo]|combust[ií]vel|gasolina|ped[áa]gio|estacionamento|claro/.test(t)) return "Transporte";
  if (/netflix|spotify|disney|prime|youtube|assinatura|tv|internet|fibra/.test(t)) return "Assinaturas";
  if (/empr[ée]stimo|financiamento|parcela|nubank|cr[ée]dito/.test(t)) return "Empréstimo";
  if (/farm[áa]cia|m[ée]dico|consulta|exame|dentista|sa[úu]de/.test(t)) return "Saúde";
  if (/faculdade|curso|livro|facul|anhanguera|idiomas|ingl[êe]s/.test(t)) return "Educação";
  if (/cinema|jogo|steam|bar|show|viagem|lazer/.test(t)) return "Lazer";
  return "Outros";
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
  const { data, month, currency, rate } = useVn();
  const sym = currency === "EUR" ? "€" : "R$";

  const [desc, setDesc] = useState("");
  const [person, setPerson] = useState("");
  const [category, setCategory] = useState("Moradia");
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [amountDigits, setAmountDigits] = useState("");
  const [installments, setInstallments] = useState(1);
  const [dateVal, setDateVal] = useState(todayIso());
  const [monthVal, setMonthVal] = useState(month);
  const [recurring, setRecurring] = useState(false);
  const [doneOrPaid, setDoneOrPaid] = useState(false);
  const [cardId, setCardId] = useState("");
  const [note, setNote] = useState("");
  const [invKind, setInvKind] = useState("Caixinha");
  const [savedDigits, setSavedDigits] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!kind) return;
    setDesc("");
    setPerson("");
    setCategory(kind === "transfer" ? "Empréstimo" : "Moradia");
    setCategoryTouched(false);
    setAmountDigits("");
    setSavedDigits("");
    setInstallments(1);
    setDateVal(todayIso());
    setMonthVal(month);
    setRecurring(false);
    setDoneOrPaid(false);
    setCardId(data.cards[0]?.id ?? "");
    setNote("");
    setInvKind("Caixinha");
    setErrorMsg("");
  }, [kind, month, data.cards]);

  function handleDescChange(nextDesc: string) {
    setDesc(nextDesc);
    if (!categoryTouched && nextDesc.trim().length >= 3) {
      setCategory(suggestCategory(nextDesc));
    }
  }

  const parsedAmount = parseCurrencyInput(amountDigits);
  const baseYm = (kind === "bill" || kind === "transfer" ? dateVal.slice(0, 7) : monthVal) || month;
  const effectiveInstallments = recurring ? 1 : Math.min(120, Math.max(1, installments));
  const totalPreview = recurring ? parsedAmount : parsedAmount * effectiveInstallments;
  const previewEndYm = !recurring && effectiveInstallments > 1 ? addMonths(baseYm, effectiveInstallments - 1) : null;

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!kind) return;
    setErrorMsg("");

    if (kind === "transfer" && !person.trim()) {
      setErrorMsg("Informe para quem é a transferência.");
      return;
    }
    if (kind !== "transfer" && kind !== "card" && !desc.trim()) {
      setErrorMsg("Informe uma descrição.");
      return;
    }
    if (kind === "card" && !desc.trim()) {
      setErrorMsg("Informe o nome do cartão.");
      return;
    }
    if (kind !== "card" && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      setErrorMsg("Informe um valor maior que zero.");
      return;
    }

    if (kind === "income") {
      actions.add("incomes", {
        id: uid(),
        desc: desc.trim(),
        amount: toBrl(parsedAmount),
        month: monthVal || month,
        recurring,
      });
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
        installments: effectiveInstallments,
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
        category,
        amount: toBrl(parsedAmount),
        date,
        done: doneOrPaid,
        installments: effectiveInstallments,
        recurring,
        paidMonths: doneOrPaid ? { [targetMonth]: true } : {},
        discountsByMonth: {},
      });
    } else if (kind === "purchase") {
      const selectedCard = cardId || data.cards[0]?.id;
      if (!selectedCard) {
        setErrorMsg("Cadastre um cartão antes de lançar uma compra.");
        return;
      }
      actions.add("purchases", {
        id: uid(),
        cardId: selectedCard,
        desc: desc.trim(),
        amount: toBrl(parsedAmount),
        installments: effectiveInstallments,
        month: monthVal || month,
        category,
        recurring,
        paidMonths: {},
        refundsByMonth: {},
      });
    } else if (kind === "card") {
      const fd = new FormData(e.currentTarget);
      const kindCard = (String(fd.get("kindCard") || "credit") as CardKind) === "meal" ? "meal" : "credit";
      const last4 = String(fd.get("last4") || "").replace(/\D/g, "").slice(0, 4);
      const closingDay = Math.min(31, Math.max(1, Number(fd.get("closingDay")) || 28));
      const dueDay = Math.min(31, Math.max(1, Number(fd.get("dueDay")) || 10));
      actions.add("cards", {
        id: uid(),
        name: desc.trim(),
        limit: toBrl(Math.max(0, parsedAmount)),
        dueDay,
        closingDay,
        last4,
        kind: kindCard,
        paidInvoices: {},
        mealAdjustmentsByMonth: {},
        invoiceRefundsByMonth: {},
      });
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
      const saved = parseCurrencyInput(savedDigits);
      actions.add("wishes", {
        id: uid(),
        title: desc.trim(),
        targetAmount: toBrl(parsedAmount),
        savedAmount: toBrl(saved),
        category,
        completed: saved >= parsedAmount,
      });
    }

    onClose();
  }

  const fmtBrlPreview = (v: number) =>
    (currency === "EUR" ? v : v).toLocaleString("pt-BR", {
      style: "currency",
      currency: currency === "EUR" ? "EUR" : "BRL",
    });

  return (
    <Modal open={!!kind} onClose={onClose} title={kind ? TITLES[kind] : "Novo lançamento"}>
      {kind && (
        <form onSubmit={handleSubmit} className="space-y-1">
          {errorMsg && (
            <div role="alert" className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {errorMsg}
            </div>
          )}

          {kind === "transfer" && (
            <Field label="Pessoa (quem recebe)">
              <input
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder="Ex: Marcia (Mãe)"
                className="vn-input"
                required
              />
            </Field>
          )}

          <Field label={kind === "card" ? "Nome do cartão" : kind === "wish" ? "Título do desejo" : "O que é / Descrição"}>
            <input
              value={desc}
              onChange={(e) => handleDescChange(e.target.value)}
              placeholder={kind === "transfer" ? "Ex: Empréstimo / Repasse" : "Ex: Supermercado / Empréstimo"}
              className="vn-input"
              required
            />
          </Field>

          {(kind === "bill" || kind === "transfer" || kind === "purchase" || kind === "wish") && (
            <Field label="Categoria (sugerida automaticamente)">
              <select
                value={category}
                onChange={(e) => {
                  setCategoryTouched(true);
                  setCategory(e.target.value);
                }}
                className="vn-input"
              >
                {CATEGORIES.map((c) => (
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
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {kind === "card" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tipo">
                <select name="kindCard" defaultValue="credit" className="vn-input">
                  <option value="credit">Crédito</option>
                  <option value="meal">Vale-refeição</option>
                </select>
              </Field>
              <Field label={`Limite / Recarga (${sym})`}>
                <input
                  inputMode="decimal"
                  value={formatCurrencyInput(amountDigits, sym)}
                  onChange={(e) => setAmountDigits(e.target.value.replace(/\D/g, ""))}
                  className="vn-input tabular-nums"
                />
              </Field>
            </div>
          )}

          {kind !== "card" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={kind === "wish" ? `Meta (${sym})` : `Valor (${sym})`}>
                <input
                  inputMode="decimal"
                  value={formatCurrencyInput(amountDigits, sym)}
                  onChange={(e) => setAmountDigits(e.target.value.replace(/\D/g, ""))}
                  className="vn-input tabular-nums"
                  required
                />
              </Field>

              {(kind === "bill" || kind === "transfer" || kind === "purchase") && (
                <Field label="Parcelas (1 = à vista)">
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
                    inputMode="decimal"
                    value={formatCurrencyInput(savedDigits, sym)}
                    onChange={(e) => setSavedDigits(e.target.value.replace(/\D/g, ""))}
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
          )}

          {(kind === "bill" || kind === "transfer") && (
            <Field label="Vencimento / data de referência">
              <input
                type="date"
                value={dateVal}
                onChange={(e) => setDateVal(e.target.value)}
                className="vn-input"
                required
              />
            </Field>
          )}

          {(kind === "income" || kind === "purchase" || kind === "investment") && (
            <Field label="Mês de referência">
              <input
                type="month"
                value={monthVal}
                onChange={(e) => setMonthVal(e.target.value)}
                className="vn-input"
                required
              />
            </Field>
          )}

          {kind === "investment" && (
            <Field label="Observação">
              <input value={note} onChange={(e) => setNote(e.target.value)} className="vn-input" />
            </Field>
          )}

          {kind === "card" && (
            <div className="grid grid-cols-3 gap-3">
              <Field label="Final (4 dígitos)">
                <input name="last4" maxLength={4} placeholder="1234" className="vn-input" />
              </Field>
              <Field label="Fechamento">
                <input name="closingDay" type="number" min={1} max={31} defaultValue={28} className="vn-input" />
              </Field>
              <Field label="Vencimento">
                <input name="dueDay" type="number" min={1} max={31} defaultValue={10} className="vn-input" />
              </Field>
            </div>
          )}

          {(kind === "income" || kind === "bill" || kind === "transfer" || kind === "purchase") && (
            <label className="mb-2 flex items-center gap-2 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                className="accent-primary"
              />
              Repetir todo mês (mensal)
            </label>
          )}

          {(kind === "bill" || kind === "transfer") && (
            <label className="mb-3 flex items-center gap-2 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={doneOrPaid}
                onChange={(e) => setDoneOrPaid(e.target.checked)}
                className="accent-primary"
              />
              {kind === "transfer" ? "Já está enviada neste mês" : "Já está paga"}
            </label>
          )}

          {(kind === "bill" || kind === "transfer" || kind === "purchase") && parsedAmount > 0 && (
            <div className="mb-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-slate-300">
              {recurring ? (
                <span>
                  Recorrente mensal: <strong className="text-foreground">{fmtBrlPreview(parsedAmount)}/mês</strong> a partir de{" "}
                  {shortMonthLabel(baseYm)}.
                </span>
              ) : (
                <span>
                  Prévia: <strong className="text-foreground">{effectiveInstallments} × {fmtBrlPreview(parsedAmount)}</strong> ={" "}
                  <strong className="text-foreground">{fmtBrlPreview(totalPreview)}</strong>
                  {previewEndYm ? ` (${shortMonthLabel(baseYm)} até ${shortMonthLabel(previewEndYm)})` : ""}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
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