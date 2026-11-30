"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export const inputClass =
  "w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted/70 focus:outline-2 focus:outline-offset-1 focus:outline-primary aria-invalid:border-bad";

export function Field({
  label,
  name,
  error,
  hint,
  children,
  className = "",
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={name} className="text-xs font-semibold text-muted">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && (
        <p id={`${name}-error`} className="text-xs font-semibold text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({ children, variant = "primary" }: { children: ReactNode; variant?: "primary" | "ghost" }) {
  const { pending } = useFormStatus();
  const style = variant === "primary" ? "bg-primary text-primary-fg" : "border border-line bg-surface text-foreground hover:bg-surface-2";
  return (
    <button type="submit" disabled={pending} className={`press leaf px-4 py-2 text-sm font-semibold disabled:opacity-60 ${style}`}>
      {pending ? "Guardando…" : children}
    </button>
  );
}

export function FormMessage({ state }: { state: { ok: boolean; message?: string } }) {
  if (!state.message) return null;
  return (
    <p role="status" className={`text-sm font-semibold ${state.ok ? "text-ok" : "text-bad"}`}>
      {state.message}
    </p>
  );
}
