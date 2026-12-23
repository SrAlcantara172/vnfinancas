import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import type { ReactNode } from "react";

export type SurfaceGlow = "none" | "green" | "amber";
export type ProgressTone = "auto" | "ok" | "warning" | "bad";

const GLOW_CLASS: Record<SurfaceGlow, string> = {
  none: "",
  green:
    "bg-[radial-gradient(ellipse_190px_115px_at_100%_0%,rgba(16,185,129,0.14),transparent_72%)]",
  amber:
    "bg-[radial-gradient(ellipse_190px_115px_at_100%_0%,rgba(245,158,11,0.15),transparent_72%)]",
};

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
  glow = "none",
  children,
  className = "",
}: {
  title: string;
  sub?: string;
  icon?: ReactNode;
  action?: ReactNode;
  glow?: SurfaceGlow;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`relative overflow-hidden rounded-2xl border border-border bg-card p-5 ${GLOW_CLASS[glow]} ${className}`}
    >
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {icon && (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold leading-tight text-foreground">{title}</h2>
            {sub && <p className="mt-0.5 text-[12.5px] text-slate-400">{sub}</p>}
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
  glow = "none",
  icon,
  footer,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "ok" | "warning" | "bad";
  glow?: SurfaceGlow;
  icon?: ReactNode;
  footer?: ReactNode;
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
    <div
      className={`relative overflow-hidden rounded-2xl border border-border bg-card p-4 ${GLOW_CLASS[glow]}`}
    >
      <div className="flex items-center justify-between gap-2 text-[12.5px] text-slate-400">
        <span className="truncate">{label}</span>
        {icon && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-muted text-slate-300">
            {icon}
          </span>
        )}
      </div>
      <p className={`mt-2 break-words tabular-nums text-2xl font-semibold tracking-tight ${toneClass}`}>
        {value}
      </p>
      {hint && <p className="mt-1 break-words text-[12px] leading-snug text-slate-400">{hint}</p>}
      {footer && <div className="mt-1.5">{footer}</div>}
    </div>
  );
}

export function Progress({
  pct,
  tone = "auto",
}: {
  pct: number;
  tone?: ProgressTone;
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const color =
    tone === "ok"
      ? "bg-emerald-500"
      : tone === "warning"
        ? "bg-amber-400"
        : tone === "bad"
          ? "bg-destructive"
          : safe > 90
            ? "bg-destructive"
            : safe >= 75
              ? "bg-amber-400"
              : "bg-sky-400";

  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${safe}%` }} />
    </div>
  );
}

export function CardLimitBar({
  usedLabel,
  limitLabel,
  remainingLabel,
  pct,
}: {
  usedLabel: string;
  limitLabel: string;
  remainingLabel?: string;
  pct: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-300">
        <span className="tabular-nums">Usado: {usedLabel}</span>
        <span className="tabular-nums">
          {remainingLabel
            ? `restam ${remainingLabel} · Limite/base: ${limitLabel}`
            : `Limite/base: ${limitLabel} (${clamped}%)`}
        </span>
      </div>
      <Progress pct={clamped} />
    </div>
  );
}

export function Btn({
  children,
  variant = "primary",
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const styles =
    variant === "secondary"
      ? "border border-border bg-muted/80 text-foreground hover:bg-accent"
      : variant === "ghost"
        ? "border border-border bg-transparent text-slate-200 hover:bg-accent"
        : variant === "danger"
          ? "bg-destructive text-white hover:bg-destructive/90"
          : "bg-primary text-primary-foreground hover:bg-primary/90";

  return (
    <button
      {...rest}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[13.5px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function PaidBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
      <CheckCircle2 className="h-3 w-3" />
      {label}
    </span>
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
  action,
  children,
}: {
  icon?: ReactNode;
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  if (!icon && !title && !action) {
    return (
      <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-6 text-center text-[13px] text-slate-400">
        {children}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-7 text-center">
      {icon && (
        <div className="mb-2 grid h-10 w-10 place-items-center rounded-full bg-muted text-slate-300">
          {icon}
        </div>
      )}
      {title && <p className="text-sm font-medium text-foreground">{title}</p>}
      <p className="mt-1 max-w-xs text-xs text-slate-400">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function RowActionsMenu({
  items,
}: {
  items: { label: string; danger?: boolean; onClick: () => void }[];
}) {
  return (
    <details className="relative">
      <summary
        aria-label="Mais ações"
        className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-xl border border-border text-slate-300 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        •••
      </summary>
      <div className="absolute right-0 z-30 mt-1 min-w-44 rounded-xl border border-border bg-popover p-1 shadow-lg">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={(e) => {
              const details = e.currentTarget.closest("details") as HTMLDetailsElement | null;
              if (details) details.open = false;
              item.onClick();
            }}
            className={`flex min-h-11 w-full items-center rounded-lg px-3 text-left text-xs font-medium ${
              item.danger
                ? "text-destructive hover:bg-destructive/15"
                : "text-popover-foreground hover:bg-accent"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </details>
  );
}

export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-slate-300">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
      <div>
        <p className="font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-slate-400">{children}</p>
      </div>
      <AlertCircle className="sr-only" />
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
            className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
