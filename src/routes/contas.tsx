import { createFileRoute } from "@tanstack/react-router";
import { Check, Plus, Repeat, Trash2 } from "lucide-react";
import { Shell, MonthBar, useForm } from "@/components/vn/shell";
import { Btn, CardBox, Empty } from "@/components/vn/ui";
import { actions, billEndMonth, billInstallmentNum, brl, isBillPaid, isRecurringBill, shortMonthLabel, useVn } from "@/lib/vn-store";

export const Route = createFileRoute("/contas")({
  head: () => ({
    meta: [
      { title: "Contas do mês — VnFinanças" },
      { name: "description", content: "Contas pagas e pendentes do mês." },
      { property: "og:title", content: "Contas do mês — VnFinanças" },
      { property: "og:description", content: "Contas pagas e pendentes do mês." },
    ],
  }),
  component: () => <Shell title="Contas do mês"><Page /></Shell>,
});

function Page() {
  const { data, month, hide } = useVn();
  const f = useForm();
  const list = data.bills
    .filter((b) => billInstallmentNum(b, month) > 0)
    .sort((a, b) => a.due.slice(8, 10).localeCompare(b.due.slice(8, 10)) || a.desc.localeCompare(b.desc));
  const pend = list.filter((b) => !isBillPaid(b, month)).reduce((s, b) => s + b.amount, 0);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Contas do mês</h1>
        <MonthBar />
      </div>

      <CardBox
        title="Contas, assinaturas e empréstimos"
        sub={<span className="tabular-nums">Pendente: {brl(pend, hide)}</span>}
        action={<Btn onClick={() => f.open("bill")}><Plus className="h-4 w-4" />Adicionar</Btn>}
      >
        {list.length === 0 ? (
          <Empty>Nenhuma conta neste mês.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {list.map((b) => {
              const isSub = isRecurringBill(b);
              const count = !isSub && b.installments && b.installments > 1 ? b.installments : 1;
              const currentNum = billInstallmentNum(b, month);
              const dueDay = b.due.slice(8, 10) || "10";
              const endYm = billEndMonth(b);
              const endLabel = endYm ? shortMonthLabel(endYm) : null;
              const paid = isBillPaid(b, month);

              return (
                <li
                  key={b.id}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 transition-all duration-200 ${
                    paid ? "rounded-lg bg-success/5 px-2.5" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 truncate text-sm">
                      <span className={`truncate transition-all duration-200 ${paid ? "text-muted-foreground line-through" : ""}`}>
                        {b.desc}
                      </span>
                      {isSub ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          <Repeat className="h-2.5 w-2.5" />mensal
                        </span>
                      ) : count > 1 && (
                        <span className="tabular-nums rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {currentNum}/{count} · acaba em {endLabel}
                        </span>
                      )}
                    </p>
                    <p className="tabular-nums text-xs text-muted-foreground">
                      {b.category} · dia {dueDay}
                      {!isSub && count > 1 ? ` · total ${brl(b.amount * count, hide)}` : !isSub ? ` · vence ${b.due.split("-").reverse().join("/")}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={`tabular-nums text-sm font-medium transition-colors duration-200 ${paid ? "text-success" : ""}`}>
                      {brl(b.amount, hide)}
                    </span>
                    <button
                      type="button"
                      onClick={() => actions.toggleBillPaid(b.id, month)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-200 ${
                        paid ? "bg-success/15 text-success hover:bg-success/25" : "bg-warning/15 text-warning hover:bg-warning/25"
                      }`}
                    >
                      {paid ? <span className="inline-flex items-center gap-1"><Check className="h-3 w-3" />Pago</span> : "Pendente"}
                    </button>
                    <button
                      type="button"
                      aria-label="Excluir"
                      onClick={() => actions.remove("bills", b.id)}
                      className="rounded p-1 text-muted-foreground transition-colors hover:text-destructive"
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
      {f.modal}
    </>
  );
}