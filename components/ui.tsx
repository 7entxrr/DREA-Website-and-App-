"use client";
import { useEffect, useRef, useState } from "react";

export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-panel ${className}`}>{children}</section>;
}

export function Stat({
  label,
  value,
  sub,
  valueClass = "",
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className={`num text-lg font-semibold leading-tight ${valueClass}`}>{value}</div>
      {sub !== undefined && <div className="num text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Pill({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "up" | "down" | "warn" | "accent";
}) {
  const tones = {
    neutral: "border-line text-muted",
    up: "border-up/40 bg-up/10 text-up",
    down: "border-down/40 bg-down/10 text-down",
    warn: "border-warn/40 bg-warn/10 text-warn",
    accent: "border-accent/40 bg-accent/10 text-accent",
  } as const;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

/** Two-step button: first click arms it, second click within 4s fires. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmText = "Sure? Click again",
  className = "",
  disabled = false,
}: {
  onConfirm: () => void | Promise<void>;
  children: React.ReactNode;
  confirmText?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function click() {
    if (busy || disabled) return;
    if (!armed) {
      setArmed(true);
      timer.current = setTimeout(() => setArmed(false), 4000);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    setArmed(false);
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={click}
      disabled={disabled || busy}
      className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-40 ${
        armed ? "border-down bg-down text-white" : "border-down/50 text-down hover:bg-down/10"
      } ${className}`}
    >
      {busy ? "…" : armed ? confirmText : children}
    </button>
  );
}

/** Modal "are you sure?" dialog. Cancel has focus by default; Esc or clicking outside cancels. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
      onClick={() => !busy && onCancel()}
      role="presentation"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-down/50 bg-panel p-5 shadow-2xl"
      >
        <h2 id="confirm-title" className="text-lg font-bold text-down">
          {title}
        </h2>
        <div className="mt-3 text-sm">{children}</div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-md border border-line px-4 py-2 text-sm font-semibold hover:bg-white/5 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={busy}
            className="rounded-md border border-down bg-down px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "Closing…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface Toast {
  id: number;
  ok: boolean;
  msg: string;
}

export function Toasts({ items, onClose }: { items: Toast[]; onClose: (id: number) => void }) {
  return (
    <div className="fixed bottom-24 right-4 z-50 flex w-96 max-w-[90vw] flex-col gap-2 lg:bottom-4">
      {items.map((t) => (
        <div
          key={t.id}
          onClick={() => onClose(t.id)}
          className={`cursor-pointer rounded-lg border px-3 py-2 text-sm shadow-lg ${
            t.ok ? "border-up/40 bg-[#0f2418] text-up" : "border-down/40 bg-[#2a1214] text-down"
          }`}
        >
          {t.ok ? "✓ " : "✕ "}
          {t.msg}
        </div>
      ))}
    </div>
  );
}
