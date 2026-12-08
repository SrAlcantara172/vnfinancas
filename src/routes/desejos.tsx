import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Gift, Pencil, Plus, Trash2 } from "lucide-react";
import { Shell } from "@/components/vn/shell";
import { Btn, Empty, Field, Modal } from "@/components/vn/ui";
import { actions, brl, CATEGORIES, toBrl, uid, useVn, type Wish } from "@/lib/vn-store";

export const Route = createFileRoute("/desejos")({
  head: () => ({
    meta: [
      { title: "Lista de Desejos — VnFinanças" },
      { name: "description", content: "Metas de compras e acompanhamento de quanto falta." },
    ],
  }),
  component: () => <Shell title="Desejos"><Page /></Shell>,
});

function Page() {
  const { data, hide, currency, rate } = useVn();
  const [openNew, setOpenNew] = useState(false);
  const [depositWish, setDepositWish] = useState<Wish | null>(null);
  const [editWish, setEditWish] = useState<Wish | null>(null);
  const sym = currency === "EUR" ? "€" : "R$";

  const fromBrlInput = (v: number) => Number((currency === "EUR" ? v / rate : v).toFixed(2));

  const totalTarget = data.wishes.filter((w) => !w.completed).reduce((s, w) => s + w.targetAmount, 0);
  const totalSaved = data.wishes.filter((w) => !w.completed).reduce((s, w) => s + w.savedAmount, 0);
  const totalRemaining = Math.max(0, totalTarget - totalSaved);

  function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get("title") || "").trim();
    const target = Number(fd.get("targetAmount"));
    const saved = Number(fd.get("savedAmount") || 0);
    const category = String(fd.get("category") || "Outros").trim();
    if (!title || !Number.isFinite(target) || target <= 0) return;

    const targetBrl = toBrl(target);
    const savedBrl = Math.max(0, toBrl(Number.isFinite(saved) ? saved : 0));

    actions.add("wishes", {
      id: uid(),
      title,
      targetAmount: targetBrl,
      savedAmount: savedBrl,
      category,
      completed: savedBrl >= targetBrl,
    });
    setOpenNew(false);
  }

  function handleDeposit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!depositWish) return;
    const fd = new FormData(e.currentTarget);
    const raw = Number(fd.get("amount"));
    if (!Number.isFinite(raw) || raw === 0) return;
    actions.addWishDeposit(depositWish.id, toBrl(raw));
    setDepositWish(null);
  }

  function handleEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editWish) return;
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get("title") || "").trim();
    const target = Number(fd.get("targetAmount"));
    const saved = Number(fd.get("savedAmount"));
    const category = String(fd.get("category") || editWish.category).trim();
    if (!title || !Number.isFinite(target) || target <= 0 || !Number.isFinite(saved) || saved < 0) return;

    const targetBrl = toBrl(target);
    const savedBrl = toBrl(saved);
    actions.update("wishes", editWish.id, {
      title,
      targetAmount: targetBrl,
      savedAmount: savedBrl,
      category,
      completed: savedBrl >= targetBrl,
    });
    setEditWish(null);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Lista de Desejos</h1>
          <p className="text-sm text-muted-foreground">Acompanhe quanto já juntou e quanto falta para conquistar cada objetivo.</p>
        </div>
        <Btn onClick={() => setOpenNew(true)}>
          <Plus className="h-4 w-4" />Novo desejo
        </Btn>
      </div>

      {/* Resumo dos desejos */}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="vn-card vn-card-glow rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-muted-foreground">Total dos desejos ativos</p>
          <p className="tabular-nums mt-1 text-xl font-semibold">{brl(totalTarget, hide)}</p>
        </div>
        <div className="vn-card vn-card-glow rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-muted-foreground">Já separado</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-success">{brl(totalSaved, hide)}</p>
        </div>
        <div className="vn-card vn-card-glow rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-muted-foreground">Quanto falta no total</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-warning">{brl(totalRemaining, hide)}</p>
        </div>
      </div>

      {data.wishes.length === 0 ? (
        <Empty>Nenhum desejo cadastrado ainda. Adicione o primeiro item que quer conquistar.</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.wishes.map((w) => {
            const missing = Math.max(0, Math.round((w.targetAmount - w.savedAmount) * 100) / 100);
            const pct = w.targetAmount > 0 ? Math.min(100, Math.round((w.savedAmount / w.targetAmount) * 100)) : 0;
            const done = w.completed || missing <= 0;

            return (
              <div
                key={w.id}
                className={`vn-card vn-card-glow rounded-2xl p-4 sm:p-5 transition-all duration-200 ${done ? "border-success/40 bg-success/5" : ""}`}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${done ? "bg-success/15 text-success" : "bg-primary/15 text-primary"}`}>
                        <Gift className="h-4 w-4" />
                      </span>
                      <h2 className="truncate text-base font-semibold">{w.title}</h2>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{w.category} · {pct}% concluído</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={done ? "Reabrir desejo" : "Marcar desejo como concluído"}
                      title={done ? "Concluído (clique para reabrir)" : "Marcar como concluído"}
                      onClick={() => actions.update("wishes", w.id, { completed: !done })}
                      className={`rounded p-1.5 transition-colors ${done ? "text-success hover:bg-accent" : "text-muted-foreground hover:bg-accent hover:text-success"}`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Editar desejo"
                      onClick={() => setEditWish(w)}
                      className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Excluir desejo"
                      onClick={() => actions.remove("wishes", w.id)}
                      className="rounded p-1.5 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mb-3 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      background: done ? "#22C55E" : "linear-gradient(90deg, #22C55E 0%, #F59E0B 55%, #38BDF8 100%)",
                    }}
                  />
                </div>

                <div className="mb-4 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Valor do item</p>
                    <p className="tabular-nums font-medium">{brl(w.targetAmount, hide)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Já tenho</p>
                    <p className="tabular-nums font-medium text-success">{brl(w.savedAmount, hide)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Falta</p>
                    <p className={`tabular-nums font-medium ${done ? "text-success" : "text-warning"}`}>
                      {done ? "Concluído!" : brl(missing, hide)}
                    </p>
                  </div>
                </div>

                {!done && (
                  <Btn variant="ghost" onClick={() => setDepositWish(w)} className="w-full">
                    <Plus className="h-4 w-4" />Adicionar valor guardado
                  </Btn>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={openNew} onClose={() => setOpenNew(false)} title="Novo desejo">
        <form onSubmit={handleCreate}>
          <Field label="O que você deseja comprar?">
            <input name="title" placeholder="Ex: Monitor ultrawide, viagem, tênis..." className="vn-input" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Valor do item (${sym})`}>
              <input name="targetAmount" type="number" step="0.01" min="0.01" placeholder="1500,00" className="vn-input" required />
            </Field>
            <Field label={`Quanto já tem (${sym})`}>
              <input name="savedAmount" type="number" step="0.01" min="0" defaultValue="0" className="vn-input" />
            </Field>
          </div>
          <Field label="Categoria">
            <select name="category" defaultValue="Outros" className="vn-input">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Btn type="submit" className="w-full">Salvar desejo</Btn>
        </form>
      </Modal>

      <Modal open={!!depositWish} onClose={() => setDepositWish(null)} title={depositWish ? `Guardar para: ${depositWish.title}` : "Guardar valor"}>
        {depositWish && (
          <form onSubmit={handleDeposit}>
            <p className="mb-3 text-xs text-muted-foreground">
              Faltam <strong className="tabular-nums text-foreground">{brl(Math.max(0, depositWish.targetAmount - depositWish.savedAmount), hide)}</strong> para atingir a meta.
            </p>
            <Field label={`Quanto você separou agora (${sym})`}>
              <input name="amount" type="number" step="0.01" placeholder="50,00" className="vn-input" required />
            </Field>
            <Btn type="submit" className="w-full">Atualizar progresso</Btn>
          </form>
        )}
      </Modal>

      <Modal open={!!editWish} onClose={() => setEditWish(null)} title="Editar desejo">
        {editWish && (
          <form onSubmit={handleEdit}>
            <Field label="Nome do item">
              <input name="title" defaultValue={editWish.title} className="vn-input" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Valor do item (${sym})`}>
                <input name="targetAmount" type="number" step="0.01" min="0.01" defaultValue={fromBrlInput(editWish.targetAmount)} className="vn-input" required />
              </Field>
              <Field label={`Quanto já tem (${sym})`}>
                <input name="savedAmount" type="number" step="0.01" min="0" defaultValue={fromBrlInput(editWish.savedAmount)} className="vn-input" required />
              </Field>
            </div>
            <Field label="Categoria">
              <select name="category" defaultValue={editWish.category} className="vn-input">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Btn type="submit" className="w-full">Salvar alterações</Btn>
          </form>
        )}
      </Modal>
    </>
  );
}