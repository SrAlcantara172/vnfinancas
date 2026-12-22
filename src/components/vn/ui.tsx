import { X } from "lucide-react";
import type { ReactNode } from "react";
export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <span
      className={`grid place-items-center rounded-xl bg-primary/15 text-sm font-bold text-primary ${className}`}
      aria-hidden="true"
    >
      VN
    </span>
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
    <section className={`rounded-2xl border border-border bg-card p-5 ${className}`}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {icon && (
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
              {icon}
            </span>
          )}
          <div>
            <h2 className="text-[15px] font-semibold leading-tight">{title}</h2>
            {sub && <p className="mt-0.5 text-[12.5px] text-slate-400">{sub}</p>}
          </div>
        </div>
        {action}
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
        <span>{label}</span>
        {icon && (
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-muted text-slate-300">
            {icon}
          </span>
        )}
      </div>
      <p className={`mt-2 tabular-nums text-2xl font-semibold tracking-tight ${toneClass}`}>{value}</p>
      {hint && <p className="mt-1 text-[12px] text-slate-400">{hint}</p>}
    </div>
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
          Limite/base: {limitLabel} ({Math.max(0, Math.round(pct))}%)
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
      className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[13.5px] font-medium transition disabled:opacity-50 ${styles} ${className}`}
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

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-6 text-center text-[13px] text-slate-400">
      {children}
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
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}