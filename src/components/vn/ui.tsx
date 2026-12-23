// src/components/vn/ui.tsx
import { MoreHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary to-emerald-500 text-sm font-bold text-white shadow-sm"
        aria-hidden="true"
      >
        VN
      </span>
      {!compact && (
        <div className="min-w-0 leading-none">
          <p className="truncate text-[15px] font-semibold tracking-tight text-foreground">VnFinanças</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Controle pessoal</p>
        </div>
      )}
    </div>
  );
}

export function CardBox({
  title,
  sub,
  icon,
  action,
  children,
  className = "",
}: {
  title: string;
  sub?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-border bg-card p-4 sm:p-5 ${className}`}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold leading-tight">{title}</h2>
            {sub && <p className="mt-0.5 truncate text-[12.5px] text-slate-400">{sub}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  hint,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "ok" | "warning" | "bad";
  icon?: ReactNode;
}) {
  const toneClass =
    tone === "ok"
      ? "text-success"
      : tone === "warning"
        ? "text-warning"
        : tone === "bad"
          ? "text-destructive"
          : "text-foreground";

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2 text-[12.5px] text-slate-400">
        <span className="truncate">{label}</span>
        {icon && (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-slate-300">
            {icon}
          </span>
        )}
      </div>
      <p className={`mt-2 tabular-nums text-2xl font-semibold tracking-tight ${toneClass}`}>{value}</p>
      {hint && <p className="mt-1 truncate text-[12px] text-slate-400">{hint}</p>}
    </div>
  );
}

export function PaidBadge({ label = "Pago" }: { label?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-medium text-success">
      {label}
    </span>
  );
}

export function Progress({ pct }: { pct: number }) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const color = safe >= 100 ? "bg-destructive" : safe >= 90 ? "bg-warning" : "bg-primary";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${safe}%` }} />
    </div>
  );
}

export function CardLimitBar({
  usedLabel,
  limitLabel,
  pct,
}: {
  usedLabel: string;
  limitLabel: string;
  pct: number;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-[12px] text-slate-300">
        <span className="tabular-nums">Usado: {usedLabel}</span>
        <span className="tabular-nums">
          Limite: {limitLabel} ({Math.max(0, Math.round(pct))}%)
        </span>
      </div>
      <Progress pct={pct} />
    </div>
  );
}

export function Btn({
  children,
  variant = "primary",
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
}) {
  const styles =
    variant === "ghost"
      ? "border border-border bg-transparent text-slate-200 hover:bg-accent"
      : variant === "danger"
        ? "bg-destructive text-white hover:bg-destructive/90"
        : "bg-primary text-primary-foreground hover:bg-primary/90";

  return (
    <button
      {...rest}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[13.5px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-[12.5px] text-slate-300">{label}</span>
      {children}
    </label>
  );
}

export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-7 text-center">
      {icon && (
        <span className="mb-2.5 grid h-11 w-11 place-items-center rounded-2xl bg-muted text-slate-400">
          {icon}
        </span>
      )}
      {title && <p className="text-[13.5px] font-medium text-slate-200">{title}</p>}
      <p className="mt-1 max-w-xs text-[13px] text-slate-400">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function RowActionsMenu({
  items,
  label = "Mais ações",
}: {
  items: Array<{ label: string; onClick: () => void; danger?: boolean }>;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid h-11 w-11 place-items-center rounded-lg border border-transparent text-slate-300 hover:border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 min-w-40 rounded-xl border border-border bg-card p-1 shadow-xl"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
              className={`flex min-h-10 w-full items-center rounded-lg px-3 text-left text-[13px] transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                item.danger ? "text-destructive" : "text-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex min-h-screen animate-pulse bg-background">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card/50 p-4 lg:block">
        <div className="mb-8 h-9 w-36 rounded-xl bg-muted" />
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-10 rounded-xl bg-muted/70" />
          ))}
        </div>
      </aside>
      <main className="flex-1 p-4 sm:p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-40 rounded-lg bg-muted" />
            <div className="h-4 w-64 rounded-lg bg-muted/60" />
          </div>
          <div className="flex gap-2">
            <div className="h-11 w-40 rounded-xl bg-muted" />
            <div className="h-11 w-32 rounded-xl bg-muted" />
          </div>
        </div>
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl border border-border bg-card p-4" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-72 rounded-2xl border border-border bg-card lg:col-span-7" />
          <div className="h-72 rounded-2xl border border-border bg-card lg:col-span-5" />
        </div>
      </main>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}