import { X } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Logo() {
  return (
    <div className="flex items-center gap-2 font-semibold tracking-tight text-foreground">
      <img src="/icon.svg" alt="" className="h-7 w-7 rounded-lg" />
      <span>VnFinanças</span>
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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="vn-card max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-b-none p-5 sm:rounded-b-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded p-1.5 text-slate-300 hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-3 block text-[13px] text-slate-300">
      <span className="mb-1.5 block font-medium text-slate-200">{label}</span>
      {children}
    </label>
  );
}

export function Btn({
  children,
  variant = "primary",
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "success" }) {
  const v = {
    primary: "bg-primary text-primary-foreground hover:bg-primary/90",
    ghost: "border border-border text-slate-200 hover:bg-accent hover:text-foreground",
    success: "bg-success/15 text-success hover:bg-success/25",
  }[variant];
  return (
    <button
      {...p}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${v} ${p.className ?? ""}`}
    >
      {children}
    </button>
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
  sub?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`vn-card rounded-2xl p-4 sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold">{title}</h3>
          {sub && <p className="mt-0.5 text-[13px] text-slate-300">{sub}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {icon && (
            <span className="grid h-8 w-8 place-items-center rounded-md border border-border text-slate-300">
              {icon}
            </span>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border p-5 text-center text-[13px] text-slate-300">
      {children}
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
  const clamped = Math.max(0, Math.min(100, pct));
  const color = clamped >= 90 ? "#EF4444" : clamped >= 75 ? "#F59E0B" : "#22C55E";
  return (
    <div className="mt-2.5">
      <div className="mb-1 flex items-center justify-between gap-2 text-[13px] text-slate-300">
        <span>Limite usado: <strong className="tabular-nums font-semibold" style={{ color }}>{pct}%</strong></span>
        <span className="tabular-nums">{usedLabel} / {limitLabel}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}