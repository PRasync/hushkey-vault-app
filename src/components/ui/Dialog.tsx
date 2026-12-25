import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface DialogProps {
  /** Read out by screen readers */
  label: string;
  /** Without it, the dialog cannot be closed by the user */
  onClose?: () => void;
  /** Off for forms: a tap next to the dialog must not lose what was typed */
  closeOnBackdrop?: boolean;
  /** At the top of the screen, so that a keyboard does not cover it */
  top?: boolean;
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
  label, onClose, closeOnBackdrop = true, top = false, className = "max-w-md", children,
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
      className={`fixed inset-0 z-[60] flex justify-center p-4 bg-black/75 animate-fade ${
        top ? "items-start pt-[calc(1rem+env(safe-area-inset-top))] md:pt-24" : "items-center"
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
        className={`relative flex flex-col w-full max-h-[90dvh] overflow-hidden bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl outline-none animate-fade-in ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};
