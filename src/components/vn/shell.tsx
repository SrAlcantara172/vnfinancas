import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Gift,
  LayoutDashboard,
  LogOut,
  PiggyBank,
  Plug,
  Plus,
  Receipt,
  Wallet,
} from "lucide-react";
import { actions, addMonths, auth, monthLabel, useVn } from "@/lib/vn-store";
import { EntryModal, type FormKind } from "./forms";
import { Logo, Modal } from "./ui";

const nav = [
  { to: "/", label: "Visão geral", mobileLabel: "Visão", icon: LayoutDashboard },
  { to: "/rendas", label: "Rendas", mobileLabel: "Rendas", icon: Wallet },
  { to: "/contas", label: "Contas", mobileLabel: "Contas", icon: Receipt },
  { to: "/transferencias", label: "Transferências", mobileLabel: "Transferências", icon: ArrowLeftRight },
  { to: "/cartoes", label: "Cartões", mobileLabel: "Cartões", icon: CreditCard },
  { to: "/investimentos", label: "Investimentos", mobileLabel: "Cofrinho", icon: PiggyBank },
  { to: "/desejos", label: "Desejos", mobileLabel: "Desejos", icon: Gift },
] as const;

export function MonthBar() {
  const { month, hide } = useVn();
  const toggleLabel = hide ? "Mostrar valores" : "Ocultar valores";
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded-md border border-border bg-card">
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => actions.setMonth(addMonths(month, -1))}
          className="min-h-10 p-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-32 text-center text-sm capitalize text-foreground">{monthLabel(month)}</span>
        <button
          type="button"
          aria-label="Próximo mês"
          onClick={() => actions.setMonth(addMonths(month, 1))}
          className="min-h-10 p-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <button
        type="button"
        aria-label={toggleLabel}
        title={toggleLabel}
        aria-pressed={hide}
        onClick={actions.toggleHide}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        {hide ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        <span className="hidden sm:inline">{toggleLabel}</span>
      </button>
    </div>
  );
}

function CurrencySwitch() {
  const { currency, rate, rateLive } = useVn();
  const opts = [
    ["BRL", "R$"],
    ["EUR", "€"],
  ] as const;
  const fmt = rate.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className="flex items-center gap-2">
      <span
        className="hidden whitespace-nowrap text-xs text-slate-300 tabular-nums sm:inline"
        title={rateLive ? "Cotação atualizada" : "Cotação estimada (sem conexão com a API)"}
      >
        1 € = R$ {fmt}
        {rateLive ? "" : " ~"}
      </span>
      <div role="group" aria-label="Moeda" className="flex rounded-md border border-border bg-card p-0.5 text-xs">
        {opts.map(([c, s]) => (
          <button
            key={c}
            type="button"
            aria-pressed={currency === c}
            onClick={() => actions.setCurrency(c)}
            className={`rounded px-2.5 py-1.5 font-medium transition-colors ${
              currency === c ? "bg-primary text-primary-foreground" : "text-slate-300 hover:text-foreground"
            }`}
          >
            {s} {c}
          </button>
        ))}
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-background px-4 py-6 md:px-8 xl:px-10">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="inline-flex items-center gap-2 text-xs text-slate-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              Carregando finanças...
            </span>
          </div>
          <div className="h-9 w-36 animate-pulse rounded-md bg-muted" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-36 animate-pulse rounded-2xl border border-border bg-card/70" />
          <div className="h-36 animate-pulse rounded-2xl border border-border bg-card/70" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="h-28 animate-pulse rounded-2xl border border-border bg-card/70" />
          <div className="h-28 animate-pulse rounded-2xl border border-border bg-card/70" />
          <div className="h-28 animate-pulse rounded-2xl border border-border bg-card/70" />
          <div className="h-28 animate-pulse rounded-2xl border border-border bg-card/70" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-64 animate-pulse rounded-2xl border border-border bg-card/70" />
          <div className="h-64 animate-pulse rounded-2xl border border-border bg-card/70" />
        </div>
      </div>
    </div>
  );
}

export function Shell({ title, children }: { title: string; children: ReactNode }) {
  const { user, authReady, loadingData, error } = useVn();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [form, setForm] = useState<FormKind | null>(null);
  const [picker, setPicker] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready && authReady && !user) navigate({ to: "/login" });
  }, [ready, authReady, user, navigate]);

  if (!ready || !authReady || (user && loadingData)) return <DashboardSkeleton />;
  if (!user) return <div className="min-h-screen bg-background" />;

  const linkCls =
    "flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-accent hover:text-foreground";

  return (
    <div className="flex min-h-screen w-full bg-background text-[13.5px] leading-relaxed">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-border bg-card/40 p-4 md:flex">
        <Logo />
        <p className="mb-2 mt-6 px-3 text-xs font-medium uppercase tracking-wider text-slate-400">Finanças</p>
        <nav aria-label="Navegação principal" className="space-y-1">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className={linkCls}
              activeProps={{ className: "bg-accent text-foreground font-medium" }}
              activeOptions={{ exact: true }}
            >
              <n.icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{n.label}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-auto flex items-center gap-2.5 border-t border-border pt-4">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/20 text-xs font-semibold text-primary">
            {user.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1 pr-1">
            <p className="truncate text-sm font-medium leading-tight text-foreground">{user.name}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
          <Link
            to="/integracao"
            aria-label="Integração MacroDroid"
            title="Integração MacroDroid"
            className="grid h-9 w-9 shrink-0 place-items-center rounded text-slate-300 hover:bg-accent hover:text-foreground"
          >
            <Plug className="h-4 w-4" />
          </Link>
          <button
            type="button"
            aria-label="Sair"
            title="Sair"
            onClick={() => auth.signOut()}
            className="grid h-9 w-9 shrink-0 place-items-center rounded text-slate-300 hover:bg-accent hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border px-4 md:px-6 xl:px-8">
          <div className="md:hidden">
            <Logo />
          </div>
          <p className="hidden text-sm text-slate-300 md:block">
            Meu espaço / <span className="font-medium text-foreground">{title}</span>
          </p>
          <div className="flex items-center gap-2">
            <CurrencySwitch />
            <button
              type="button"
              onClick={() => setPicker(true)}
              className="hidden min-h-10 items-center gap-2 rounded-md bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 md:inline-flex"
            >
              <Plus className="h-4 w-4" />
              Novo lançamento
            </button>
            <Link to="/integracao" aria-label="Integração MacroDroid" className="grid h-10 w-10 place-items-center text-slate-300 md:hidden">
              <Plug className="h-4 w-4" />
            </Link>
            <button
              type="button"
              aria-label="Sair"
              onClick={() => auth.signOut()}
              className="grid h-10 w-10 place-items-center text-slate-300 md:hidden"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-32 pt-6 md:px-6 xl:px-8 md:pb-10">
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <span>{error}</span>
              <button type="button" onClick={actions.clearError} className="shrink-0 underline">
                Fechar
              </button>
            </div>
          )}
          {children}
        </main>
      </div>

      <nav
        aria-label="Menu inferior"
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-1 overflow-x-auto border-t border-border bg-background/95 px-1.5 py-1.5 backdrop-blur md:hidden"
      >
        {nav.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="flex min-h-12 min-w-[64px] shrink-0 flex-col items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-slate-300 transition-colors"
            activeProps={{ className: "bg-primary/15 text-primary font-medium" }}
            activeOptions={{ exact: true }}
          >
            <n.icon className="h-4 w-4" />
            <span className="truncate">{n.mobileLabel}</span>
          </Link>
        ))}
      </nav>

      <button
        type="button"
        aria-label="Novo lançamento"
        onClick={() => setPicker(true)}
        className="fixed bottom-20 right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-95 md:hidden"
      >
        <Plus className="h-6 w-6" />
      </button>

      <Modal open={picker} onClose={() => setPicker(false)} title="O que deseja lançar?">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(
            [
              ["income", "Renda", Wallet],
              ["bill", "Conta do mês", Receipt],
              ["transfer", "Transferência", ArrowLeftRight],
              ["purchase", "Compra no cartão", CreditCard],
              ["card", "Novo cartão", CreditCard],
              ["investment", "Investimento", PiggyBank],
              ["wish", "Desejo", Gift],
            ] as const
          ).map(([k, l, I]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setPicker(false);
                setForm(k);
              }}
              className="flex min-h-12 items-center gap-2.5 rounded-lg border border-border p-3 text-left text-sm text-foreground hover:bg-accent"
            >
              <I className="h-4 w-4 shrink-0 text-primary" />
              {l}
            </button>
          ))}
        </div>
      </Modal>
      <EntryModal kind={form} onClose={() => setForm(null)} />
    </div>
  );
}

export function useForm() {
  const [form, setForm] = useState<FormKind | null>(null);
  return { open: setForm, modal: <EntryModal kind={form} onClose={() => setForm(null)} /> };
}