import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** Small, consistent building blocks for the backoffice. Server-component safe. */

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl text-lagoon-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-lagoon-700/70">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, children, className = "", actions }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-lagoon-900/5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="min-w-0 text-sm font-semibold uppercase tracking-wider text-lagoon-700/70 [overflow-wrap:anywhere]">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

const buttonStyles = {
  primary: "bg-lagoon-900 text-sand-50 hover:bg-lagoon-800",
  accent: "bg-terracotta-500 text-white hover:bg-terracotta-600",
  ghost: "border border-lagoon-900/15 text-lagoon-900 hover:bg-lagoon-900/5",
  danger: "border border-red-200 text-red-700 hover:bg-red-50",
} as const;
export type ButtonVariant = keyof typeof buttonStyles;

export function buttonClass(variant: ButtonVariant = "primary", size: "sm" | "md" = "md") {
  return `inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
    size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm"
  } ${buttonStyles[variant]}`;
}

export function Button({ variant, size, className = "", ...props }: ComponentProps<"button"> & { variant?: ButtonVariant; size?: "sm" | "md" }) {
  return <button type="button" {...props} className={`${buttonClass(variant, size)} ${className}`} />;
}

export function ButtonLink({ variant, size, className = "", ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: "sm" | "md" }) {
  return <Link {...props} className={`${buttonClass(variant, size)} ${className}`} />;
}

export const inputClass =
  "w-full rounded-xl border border-lagoon-900/15 bg-white px-3 py-2 text-sm text-lagoon-900 placeholder:text-lagoon-700/40 focus:border-terracotta-400 focus:outline-none focus:ring-2 focus:ring-terracotta-400/30";

export function Field({ label, hint, error, children, className = "" }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-sm font-medium text-lagoon-900">{label}</span>
      {children}
      {error ? <span className="block text-xs text-red-700">{error}</span> : hint ? <span className="block text-xs text-lagoon-700/60">{hint}</span> : null}
    </label>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "success" | "error"; children: ReactNode }) {
  const styles = {
    info: "bg-lagoon-900/5 text-lagoon-900",
    success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    error: "bg-red-50 text-red-800 ring-red-200",
  }[tone];
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm ring-1 ring-transparent ${styles}`}>
      {children}
    </p>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-lagoon-900/20 p-10 text-center">
      <p className="font-medium text-lagoon-900">{title}</p>
      {children && <div className="mt-2 text-sm text-lagoon-700/70">{children}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" }) {
  const styles = {
    neutral: "bg-lagoon-900/5 text-lagoon-800",
    good: "bg-emerald-50 text-emerald-700",
    warn: "bg-amber-50 text-amber-700",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${styles}`}>{children}</span>;
}

const dateFormat = new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" });
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : dateFormat.format(d);
}

const calendarDateFormat = new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeZone: "UTC" });
export function formatCalendarDate(value: string): string {
  return calendarDateFormat.format(new Date(value));
}

export function formatMoney(cents: number, currency = "EUR"): string {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency }).format(cents / 100);
}
