import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowDownLeft, PiggyBank, Plus, Trash2 } from "lucide-react";
import { Shell } from "@/components/vn/shell";
import { Btn, CardBox, Empty, Field, Modal } from "@/components/vn/ui";
import { actions, brl, INVESTMENT_KINDS, monthLabel, toBrl, uid, useVn } from "@/lib/vn-store";

export const Route = createFileRoute("/investimentos")({
  head: () => ({
    meta: [
      { title: "Investimentos e Cofrinho — VnFinanças" },
      { name: "description", content: "Caixinhas, fundos e reservas acumuladas." },
    ],
  }),
  component: () => <Shell title="Investimentos"><Page /></Shell>,
});

const BAR_COLORS = ["#22C55E", "#F59E0B", "#38BDF8"];

function Page() {
  const { data, month, hide, currency } = useVn();
  const [openAdd, setOpenAdd] = useState(false);
  const [openWithdraw, setOpenWithdraw] = useState(false);
  const sym = currency === "EUR" ? "€" : "R$";

  const totalSaved = data.investments.reduce((s, i) => s + i.amount, 0);

  // Agrupa por local/caixinha para mostrar o saldo acumulado de cada reserva
  const grouped = Object.values(
    data.investments.reduce<Record<string, { name: string; kind: string; total: number }>>((acc, item) => {
      const key = `${item.kind}::${item.name.trim().toLowerCase()}`;
      if (!acc[key]) acc[key] = { name: item.name, kind: item.kind, total: 0 };
      acc[key]!.total = Math.round((acc[key]!.total + item.amount) * 100) / 100;
      return acc;
    }, {}),
  ).sort((a, b) => b.total - a.total);

  function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") || "").trim();
    const kind = String(fd.get("kind") || "Caixinha").trim();
    const raw = Number(fd.get("amount"));
    const targetMonth = String(fd.get("month") || month).trim() || month;
    const note = String(fd.get("note") || "").trim();
    if (!name || !Number.isFinite(raw) || raw <= 0) return;

    actions.add("investments", {
      id: uid(),
      name,
      kind,
      amount: toBrl(raw),
      month: targetMonth,
      ...(note ? { note } : {}),
    });
    setOpenAdd(false);
  }

  function handleWithdraw(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const target = String(fd.get("target") || "");
    const [kind, name] = target.split("::");
    const raw = Number(fd.get("amount"));
    const note = String(fd.get("note") || "").trim() || "Resgate";
    if (!name || !Number.isFinite(raw) || raw <= 0) return;

    actions.add("investments", {
      id: uid(),
      name,
      kind: kind || "Caixinha",
      amount: -toBrl(raw),
      month,
      note,
    });
    setOpenWithdraw(false);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Investimentos</h1>
          <p className="text-sm text-muted-foreground">Seu cofrinho acumulado em caixinhas, fundos e reservas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => setOpenAdd(true)}>
            <Plus className="h-4 w-4" />Guardar dinheiro
          </Btn>
          {grouped.length > 0 && (
            <Btn variant="ghost" onClick={() => setOpenWithdraw(true)}>
              <ArrowDownLeft className="h-4 w-4" />Resgatar
            </Btn>
          )}
        </div>
      </div>

      {/* Card Resumo Cofrinho */}
      <div
        className="vn-card mb-4 rounded-2xl p-4 sm:p-5"
        style={{
          background: "radial-gradient(90% 120% at 100% 0%, rgba(34, 197, 94, 0.14) 0%, rgba(56, 189, 248, 0.08) 45%, var(--card) 100%)",
        }}
      >
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <PiggyBank className="h-4 w-4 text-success" />
          <span>Total no cofrinho</span>
        </div>
        <p className="tabular-nums mt-2 text-3xl font-bold text-success">{brl(totalSaved, hide)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{grouped.length} reserva(s) ativa(s)</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CardBox title="Onde está guardado" sub="Saldo por caixinha, fundo ou reserva" icon={<PiggyBank className="h-4 w-4" />}>
          {grouped.length === 0 ? (
            <Empty>Nenhum valor guardado ainda. Clique em "Guardar dinheiro".</Empty>
          ) : (
            <div className="space-y-3">
              {grouped.map((g, idx) => {
                const share = totalSaved > 0 ? Math.max(0, Math.min(100, Math.round((g.total / totalSaved) * 100))) : 0;
                const color = BAR_COLORS[idx % BAR_COLORS.length]!;
                return (
                  <div key={`${g.kind}-${g.name}`} className="rounded-xl border border-border bg-background/40 p-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{g.name}</p>
                        <p className="text-xs text-muted-foreground">{g.kind} · {share}% do cofrinho</p>
                      </div>
                      <p className={`tabular-nums shrink-0 text-sm font-semibold ${g.total < 0 ? "text-destructive" : "text-success"}`}>
                        {brl(g.total, hide)}
                      </p>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${share}%`, background: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBox>

        <CardBox title="Histórico de movimentações" sub="Aportes e resgates registrados">
          {data.investments.length === 0 ? (
            <Empty>Nenhuma movimentação registrada.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {data.investments.map((inv) => (
                <li key={inv.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{inv.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {inv.kind} · <span className="capitalize">{monthLabel(inv.month)}</span>
                      {inv.note ? ` · ${inv.note}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`tabular-nums font-medium ${inv.amount < 0 ? "text-destructive" : "text-success"}`}>
                      {inv.amount >= 0 ? `+${brl(inv.amount, hide)}` : brl(inv.amount, hide)}
                    </span>
                    <button
                      type="button"
                      aria-label="Excluir movimentação"
                      onClick={() => actions.remove("investments", inv.id)}
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBox>
      </div>

      <Modal open={openAdd} onClose={() => setOpenAdd(false)} title="Guardar dinheiro">
        <form onSubmit={handleAdd}>
          <Field label="Tipo">
            <select name="kind" defaultValue="Caixinha" className="vn-input">
              {INVESTMENT_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </Field>
          <Field label="Onde está guardado (nome)">
            <input name="name" placeholder="Ex: Caixinha Nubank, Reserva de emergência..." className="vn-input" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Valor (${sym})`}>
              <input name="amount" type="number" step="0.01" min="0.01" placeholder="100,00" className="vn-input" required />
            </Field>
            <Field label="Mês">
              <input name="month" type="month" defaultValue={month} className="vn-input" />
            </Field>
          </div>
          <Field label="Observação (opcional)">
            <input name="note" placeholder="Ex: Aporte mensal, rendimento..." className="vn-input" />
          </Field>
          <Btn type="submit" className="w-full">Salvar no cofrinho</Btn>
        </form>
      </Modal>

      <Modal open={openWithdraw} onClose={() => setOpenWithdraw(false)} title="Resgatar do cofrinho">
        <form onSubmit={handleWithdraw}>
          <Field label="De qual reserva">
            <select name="target" className="vn-input">
              {grouped.map((g) => (
                <option key={`${g.kind}::${g.name}`} value={`${g.kind}::${g.name}`}>
                  {g.name} ({g.kind} — {brl(g.total, hide)})
                </option>
              ))}
            </select>
          </Field>
          <Field label={`Valor do resgate (${sym})`}>
            <input name="amount" type="number" step="0.01" min="0.01" className="vn-input" required />
          </Field>
          <Field label="Motivo (opcional)">
            <input name="note" placeholder="Ex: Uso emergencial, compra planejada..." className="vn-input" />
          </Field>
          <Btn type="submit" className="w-full">Confirmar resgate</Btn>
        </form>
      </Modal>
    </>
  );
}