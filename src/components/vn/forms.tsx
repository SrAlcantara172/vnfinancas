import { type FormEvent } from "react";
import { actions, CATEGORIES, INVESTMENT_KINDS, toBrl, uid, useVn, type CardKind } from "@/lib/vn-store";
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

export function EntryModal({ kind, onClose }: { kind: FormKind | null; onClose: () => void }) {
  const { data, month, currency, rate } = useVn();
  const sym = currency === "EUR" ? "€" : "R$";

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!kind) return;
    const fd = new FormData(e.currentTarget);

    if (kind === "income") {
      const desc = String(fd.get("desc") || "").trim();
      const amount = Number(fd.get("amount"));
      const targetMonth = String(fd.get("month") || month).trim() || month;
      const recurring = Boolean(fd.get("recurring"));
      if (!desc || !Number.isFinite(amount) || amount <= 0) return;
      actions.add("incomes", { id: uid(), desc, amount: toBrl(amount), month: targetMonth, recurring });
    }

    if (kind === "bill") {
      const desc = String(fd.get("desc") || "").trim();
      const amount = Number(fd.get("amount"));
      const category = String(fd.get("category") || "Outros");
      const due = String(fd.get("due") || `${month}-10`).trim() || `${month}-10`;
      const recurring = Boolean(fd.get("recurring"));
      const installments = recurring ? 1 : Math.min(120, Math.max(1, Number(fd.get("installments")) || 1));
      const paid = Boolean(fd.get("paid"));
      const dueMonth = due.slice(0, 7) || month;
      if (!desc || !Number.isFinite(amount) || amount <= 0) return;
      actions.add("bills", {
        id: uid(),
        desc,
        amount: toBrl(amount),
        category,
        due,
        paid,
        installments,
        recurring,
        paidMonths: paid ? { [dueMonth]: true } : {},
        discountsByMonth: {},
      });
    }

    if (kind === "transfer") {
      const person = String(fd.get("person") || "").trim();
      const desc = String(fd.get("desc") || "").trim();
      const amount = Number(fd.get("amount"));
      const category = String(fd.get("category") || "Empréstimo");
      const date = String(fd.get("date") || `${month}-10`).trim() || `${month}-10`;
      const recurring = Boolean(fd.get("recurring"));
      const installments = recurring ? 1 : Math.min(120, Math.max(1, Number(fd.get("installments")) || 1));
      const done = Boolean(fd.get("done"));
      const targetMonth = date.slice(0, 7) || month;
      if (!person || !Number.isFinite(amount) || amount <= 0) return;
      actions.add("transfers", {
        id: uid(),
        person,
        desc: desc || person,
        category,
        amount: toBrl(amount),
        date,
        done,
        installments,
        recurring,
        paidMonths: done ? { [targetMonth]: true } : {},
        discountsByMonth: {},
      });
    }

    if (kind === "purchase") {
      const cardId = String(fd.get("cardId") || data.cards[0]?.id || "");
      const desc = String(fd.get("desc") || "").trim();
      const amount = Number(fd.get("amount"));
      const category = String(fd.get("category") || "Outros");
      const targetMonth = String(fd.get("month") || month).trim() || month;
      const recurring = Boolean(fd.get("recurring"));
      const installments = recurring ? 1 : Math.min(120, Math.max(1, Number(fd.get("installments")) || 1));
      if (!cardId || !desc || !Number.isFinite(amount) || amount <= 0) return;
      actions.add("purchases", {
        id: uid(),
        cardId,
        desc,
        amount: toBrl(amount),
        installments,
        month: targetMonth,
        category,
        recurring,
        paidMonths: {},
        refundsByMonth: {},
      });
    }

    if (kind === "card") {
      const name = String(fd.get("name") || "").trim();
      const limit = Number(fd.get("limit"));
      const kindCard = (String(fd.get("kindCard") || "credit") as CardKind) === "meal" ? "meal" : "credit";
      const last4 = String(fd.get("last4") || "").replace(/\D/g, "").slice(0, 4);
      const closingDay = Math.min(31, Math.max(1, Number(fd.get("closingDay")) || 28));
      const dueDay = Math.min(31, Math.max(1, Number(fd.get("dueDay")) || 10));
      if (!name || !Number.isFinite(limit) || limit < 0) return;
      actions.add("cards", {
        id: uid(),
        name,
        limit: toBrl(limit),
        dueDay,
        closingDay,
        last4,
        kind: kindCard,
        paidInvoices: {},
        mealAdjustmentsByMonth: {},
        invoiceRefundsByMonth: {},
      });
    }

    if (kind === "investment") {
      const name = String(fd.get("name") || "").trim();
      const invKind = String(fd.get("invKind") || "Caixinha");
      const amount = Number(fd.get("amount"));
      const targetMonth = String(fd.get("month") || month).trim() || month;
      const note = String(fd.get("note") || "").trim();
      if (!name || !Number.isFinite(amount) || amount <= 0) return;
      actions.add("investments", {
        id: uid(),
        name,
        kind: invKind,
        amount: toBrl(amount),
        month: targetMonth,
        ...(note ? { note } : {}),
      });
    }

    if (kind === "wish") {
      const title = String(fd.get("title") || "").trim();
      const targetAmount = Number(fd.get("targetAmount"));
      const savedAmount = Number(fd.get("savedAmount") || 0);
      const category = String(fd.get("category") || "Outros");
      if (!title || !Number.isFinite(targetAmount) || targetAmount <= 0) return;
      const safeSaved = Math.max(0, Number.isFinite(savedAmount) ? savedAmount : 0);
      actions.add("wishes", {
        id: uid(),
        title,
        targetAmount: toBrl(targetAmount),
        savedAmount: toBrl(safeSaved),
        category,
        completed: safeSaved >= targetAmount,
      });
    }

    onClose();
  }

  return (
    <Modal open={!!kind} onClose={onClose} title={kind ? TITLES[kind] : "Novo lançamento"}>
      {kind === "income" && (
        <form onSubmit={handleSubmit}>
          <Field label="Descrição">
            <input name="desc" placeholder="Ex: Salário / Vale" className="vn-input" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Valor (${sym})`}>
              <input name="amount" type="number" step="0.01" min="0.01" className="vn-input" required />
            </Field>
            <Field label="Mês">
              <input name="month" type="month" defaultValue={month} className="vn-input" required />
            </Field>
          </div>
          <label className="mb-4 flex items-center gap-2 text-sm">
            <input type="checkbox" name="recurring" className="accent-primary" />
            Repetir todo mês (mensal)
          </label>
          <Btn type="submit" className="w-full">Salvar</Btn>
        </form>
      )}

      {kind === "bill" && (
        <form onSubmit={handleSubmit}>
          <Field label="Categoria">
            <select name="category" defaultValue="Moradia" className="vn-input">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="O que é / Descrição">
            <input name="desc" placeholder="Ex: Empréstimo pessoal" className="vn-input" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Valor da parcela (${sym})`}>
              <input name="amount" type="number" step="0.01" min="0.01" placeholder="176.94" className="vn-input" required />
            </Field>
            <Field label="Parcelas (1 = à vista)">
              <input name="installments" type="number" min={1} max={120} defaultValue={1} className="vn-input" />
            </Field>
          </div>
          <Field label="Data da 1ª fatura / vencimento">
            <input name="due" type="date" defaultValue={`${month}-10`} className="vn-input" required />
          </Field>
          <label className="mb-2 flex items-center gap-2 text-sm">
            <input type="checkbox" name="recurring" className="accent-primary" />
            Repetir todo mês (mensal)
          </label>
          <label className="mb-4 flex items-center gap-2 text-sm">
            <input type="checkbox" name="paid" className="accent-primary" />
            Já está paga
          </label>
          <Btn type="submit" className="w-full">Salvar</Btn>
        </form>
      )}

      {kind === "transfer" && (
        <form onSubmit={handleSubmit}>
          <Field label="Pessoa">
            <input name="person" placeholder="Ex: Marcia (Mãe)" className="vn-input" required />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="O que é / Descrição">
              <input name="desc" placeholder="Ex: Empréstimo / Repasse" className="vn-input" />
            </Field>
            <Field label="Categoria">
              <select name="category" defaultValue="Empréstimo" className="vn-input">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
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
            <input name="date" type="date" defaultValue={`${month}-10`} className="vn-input" required />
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
      )}

      {kind === "purchase" && (
        <form onSubmit={handleSubmit}>
          <Field label="Cartão">
            <select name="cardId" defaultValue={data.cards[0]?.id ?? ""} className="vn-input">
              {data.cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Descrição">
            <input name="desc" placeholder="Ex: Mercado / Assinatura" className="vn-input" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Valor (${sym})`}>
              <input name="amount" type="number" step="0.01" min="0.01" className="vn-input" required />
            </Field>
            <Field label="Parcelas (1 = à vista)">
              <input name="installments" type="number" min={1} max={120} defaultValue={1} className="vn-input" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Categoria">
              <select name="category" defaultValue="Outros" className="vn-input">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Mês inicial">
              <input name="month" type="month" defaultValue={month} className="vn-input" required />
            </Field>
          </div>
          <label className="mb-4 flex items-center gap-2 text-sm">
            <input type="checkbox" name="recurring" className="accent-primary" />
            Repetir todo mês (assinatura recorrente)
          </label>
          <Btn type="submit" className="w-full">Salvar</Btn>
        </form>
      )}

      {kind === "card" && (
        <form onSubmit={handleSubmit}>
          <Field label="Nome do cartão">
            <input name="name" placeholder="Ex: Nubank / Pluxee" className="vn-input" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo">
              <select name="kindCard" defaultValue="credit" className="vn-input">
                <option value="credit">Crédito</option>
                <option value="meal">Vale-refeição</option>
              </select>
            </Field>
            <Field label={`Limite / Recarga (${sym})`}>
              <input name="limit" type="number" step="0.01" min="0" className="vn-input" required />
            </Field>
          </div>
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
          <Btn type="submit" className="w-full">Salvar</Btn>
        </form>
      )}

      {kind === "investment" && (
        <form onSubmit={handleSubmit}>
          <Field label="Nome">
            <input name="name" placeholder="Ex: Reserva de emergência" className="vn-input" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo">
              <select name="invKind" defaultValue="Caixinha" className="vn-input">
                {INVESTMENT_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </Field>
            <Field label={`Valor (${sym})`}>
              <input name="amount" type="number" step="0.01" min="0.01" className="vn-input" required />
            </Field>
          </div>
          <Field label="Mês">
            <input name="month" type="month" defaultValue={month} className="vn-input" required />
          </Field>
          <Field label="Observação">
            <input name="note" className="vn-input" />
          </Field>
          <Btn type="submit" className="w-full">Salvar</Btn>
        </form>
      )}

      {kind === "wish" && (
        <form onSubmit={handleSubmit}>
          <Field label="Título">
            <input name="title" className="vn-input" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Meta (${sym})`}>
              <input name="targetAmount" type="number" step="0.01" min="0.01" className="vn-input" required />
            </Field>
            <Field label={`Guardado (${sym})`}>
              <input name="savedAmount" type="number" step="0.01" min="0" defaultValue={0} className="vn-input" />
            </Field>
          </div>
          <Field label="Categoria">
            <select name="category" defaultValue="Outros" className="vn-input">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Btn type="submit" className="w-full">Salvar</Btn>
        </form>
      )}
    </Modal>
  );
}