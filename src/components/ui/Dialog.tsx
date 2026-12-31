import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, X } from "lucide-react";
import { IconButton } from "./IconButton";

interface DialogProps {
  /** Read out by screen readers */
  label: string;
  /** Without it, the dialog cannot be closed by the user */
  onClose?: () => void;
  /** Off for forms: a tap next to the dialog must not lose what was typed */
  closeOnBackdrop?: boolean;
  /** At the top of the screen, so that a keyboard does not cover it */
  top?: boolean;
  /** A panel at the right side, for tasks with steps. It covers a phone completely. */
  side?: boolean;
  /** Glass over the page, with a light scrim, for the search palette. Use with `top`. */
  glass?: boolean;
  className?: string;
  children: React.ReactNode;
}

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Open dialogs. Only the last one gets the keys. */
const open: HTMLElement[] = [];

/**
 * The frame of every pop-up: dark backdrop, Esc closes it, and Tab stays inside.
 * The element with `data-autofocus` gets the focus.
 */
export const Dialog: React.FC<DialogProps> = ({
  label, onClose, closeOnBackdrop = true, top = false, side = false, glass = false, className = "max-w-[var(--size-window)]", children,
}) => {
  const panel = useRef<HTMLDivElement>(null);
  // Read this while drawing: afterwards an autoFocus field already has the focus
  const [before] = useState(() => document.activeElement as HTMLElement | null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const element = panel.current!;
    open.push(element);
    if (!element.contains(document.activeElement)) {
      (element.querySelector<HTMLElement>("[data-autofocus]") ?? element).focus();
    }

    const onKey = (event: KeyboardEvent) => {
      if (open[open.length - 1] !== element) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close.current?.();
      }
      if (event.key !== "Tab") return;
      const items = [...element.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (item) => item.offsetParent !== null
      );
      const first = items[0] ?? element;
      const last = items[items.length - 1] ?? element;
      const current = document.activeElement;
      const outside = !element.contains(current) || current === element;
      if (event.shiftKey ? outside || current === first : outside || current === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      open.splice(open.indexOf(element), 1);
      if (before?.isConnected) before.focus();
    };
  }, [before]);

  return createPortal(
    <div
      className={`fixed inset-0 z-[60] flex animate-fade ${glass ? "bg-scrim-glass" : "bg-scrim"} ${
        side ? "justify-end"
        : top ? "justify-center p-4 items-start pt-[calc(1rem+env(safe-area-inset-top))] md:pt-24"
        : "justify-center items-end sm:items-center sm:p-4"
      }`}
      // React sends events of a portal to its parents: a click here is not a click there
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`relative flex flex-col w-full text-ink outline-none ${
          glass ? "hk-glass hk-lit" : "bg-panel shadow-window"
        } ${
          side
            ? "h-full sm:max-w-md sm:border-l border-divider pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] animate-slide-in"
            : top
              ? `max-h-[90dvh] overflow-hidden ${glass ? "rounded-glass" : "rounded-window"} animate-fade-in ${className}`
              : `max-h-[90dvh] overflow-hidden max-sm:max-w-none rounded-t-window sm:rounded-window pb-[env(safe-area-inset-bottom)] sm:pb-0 animate-fade-in ${className}`
        }`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};

/** The top of a dialog. With `onBack`, it leads to the step before. */
export const DialogHeader: React.FC<{
  title: string;
  /** What it is about, for example the name of the item */
  text?: string;
  onClose: () => void;
  onBack?: () => void;
}> = ({ title, text, onClose, onBack }) => (
  <div className={`shrink-0 pr-3.5 py-3.5 border-b border-divider flex items-center gap-2 ${onBack ? "pl-3.5" : "pl-6"}`}>
    {onBack && <IconButton label="Back" onClick={onBack}><ArrowLeft size={20} /></IconButton>}
    <div className="flex-1 min-w-0">
      <h2 className="text-window-title text-ink">{title}</h2>
      {text && <p className="mt-0.5 text-label text-dim truncate">{text}</p>}
    </div>
    <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
  </div>
);
