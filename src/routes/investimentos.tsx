import { createFileRoute } from "@tanstack/react-router";
import { PiggyBank, Plus, Trash2 } from "lucide-react";
import { MonthBar, Shell, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty } from "@/components/vn/ui";
import { actions, brl, monthLabel, useVn } from "@/lib/vn-store";

export const Route = createFileRoute("/investimentos")({
  head: () => ({ meta: [{ title: "Investimentos — VnFinanças" }] }),
  component: () => <Shell title="Investimentos"><Page /></Shell>,
});

function Page() {
  const { data, month, hide } = useVn();
  const f = useForm();
  const total = data.investments.reduce((s, i) => s + i.amount, 0);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Cofrinho e Investimentos</h1>
          <p className="text-[13.5px] text-slate-300">Reservas acumuladas até {monthLabel(month)}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthBar />
          <Btn onClick={() => f.open("investment")}><Plus className="h-4 w-4" />Guardar dinheiro</Btn>
        </div>
      </div>

      <CardBox title="Reservas" sub={`Total: ${brl(total, hide)}`} icon={<PiggyBank className="h-4 w-4" />}>
        {data.investments.length === 0 ? (
          <div className="space-y-3">
            <Empty>Nenhuma reserva guardada ainda.</Empty>
            <div className="flex justify-center">
              <Btn onClick={() => f.open("investment")}><Plus className="h-4 w-4" />Guardar dinheiro</Btn>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {data.investments.map((inv) => (
              <li key={inv.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium">{inv.name}</p>
                  <p className="text-[13px] text-slate-300">{inv.kind}{inv.note ? ` · ${inv.note}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums font-medium text-success">{brl(inv.amount, hide)}</span>
                  <button type="button" aria-label="Remover reserva" onClick={() => actions.remove("investments", inv.id)} className="grid h-9 w-9 place-items-center rounded text-slate-300 hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBox>

      {f.modal}
    </>
  );
}