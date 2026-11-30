"use client";

/**
 * Shared web primitives. Same component language as mobile/src/components/ui.tsx:
 * tonal monogram avatars, forest/ivory surfaces, Lucide icons, sheets on phones.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export function Wordmark({ dark, className = "" }: { dark?: boolean; className?: string }) {
  return (
    <span className={`wordmark${dark ? " on-dark" : ""} ${className}`}>
      <span className="wordmark-glyph" aria-hidden>
        <Icon name="audio" size={16} strokeWidth={2.25} />
      </span>
      dubash
    </span>
  );
}

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter((w) => /\p{L}/u.test(w[0] ?? ""))
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

/** One avatar treatment everywhere: a tonal monogram, never a random colour. */
export function Avatar({ name, size = 44, dark }: { name: string; size?: number; dark?: boolean }) {
  return (
    <span
      className={`avatar${dark ? " avatar-dark" : ""}`}
      style={{ "--avatar-size": `${size}px` } as React.CSSProperties}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/**
 * Modal built on <dialog>: focus trap, Escape and inert background come from the
 * browser. Renders as a bottom sheet on phones (see .dialog in globals.css).
 */
export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  dark,
  children,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  dark?: boolean;
  children: ReactNode;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const titleId = labelledBy ?? `dlg-${title.replace(/\W+/g, "-").toLowerCase()}`;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`dialog${dark ? " dialog-dark on-dark" : ""}`}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Click on the backdrop (the dialog element itself, outside its content).
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <span className="dialog-handle" aria-hidden />
      <div className="dialog-head">
        <div>
          <h2 id={titleId} className="t-title3">
            {title}
          </h2>
          {subtitle && <p className="t-secondary">{subtitle}</p>}
        </div>
        <button
          type="button"
          className={`icon-btn ${dark ? "icon-btn-glass" : "icon-btn-surface"}`}
          onClick={onClose}
          aria-label="Close"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

// --- toasts -------------------------------------------------------------------

export interface ToastItem {
  id: number;
  text: string;
  icon?: IconName;
}

/** Tiny toast queue: `show("Link copied")`; render <Toasts items={…} />. */
export function useToasts(ms = 2400) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const show = useCallback(
    (text: string, icon: IconName = "checkCircle") => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { id, text, icon }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), ms);
    },
    [ms],
  );
  return { items, show };
}

export function Toasts({ items }: { items: ToastItem[] }) {
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {items.map((t) => (
        <div className="toast" key={t.id}>
          {t.icon && <Icon name={t.icon} size={18} />}
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** Copy text to the clipboard; resolves false where the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
