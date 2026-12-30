import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";
import { IconButton } from "./IconButton";

export interface MenuOption {
  label: string;
  icon: React.ElementType;
  onSelect: () => void;
  danger?: boolean;
}

/** The three dots of a row, with more actions */
export const Menu: React.FC<{
  /** "More options for Netflix" */
  label: string;
  options: (MenuOption | false | undefined | "" | null)[];
}> = ({ label, options }) => {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const shown = options.filter(Boolean) as MenuOption[];

  const close = (focusButton = true) => {
    setOpen(false);
    if (focusButton) button.current?.querySelector("button")?.focus();
  };

  // Next to the button, but always inside the window
  useLayoutEffect(() => {
    if (!open || !list.current || !button.current) return;
    const at = button.current.getBoundingClientRect();
    const { offsetHeight: height, offsetWidth: width } = list.current;
    const below = at.bottom + 4;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, at.top - height - 4) : below;
    list.current.style.top = `${top}px`;
    list.current.style.left = `${Math.max(8, at.right - width)}px`;
    list.current.querySelector("button")?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPress = (event: Event) => {
      const target = event.target as Node;
      if (!list.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    const onScroll = (event: Event) => {
      if (!list.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("mousedown", onPress);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onPress);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const buttons = [...list.current!.querySelectorAll("button")];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      buttons[(next + buttons.length) % buttons.length].focus();
    } else if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close();
    }
  };

  return (
    <>
      <span ref={button} className="shrink-0">
        <IconButton label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <MoreVertical size={18} />
        </IconButton>
      </span>
      {open &&
        createPortal(
          <div
            ref={list}
            role="menu"
            aria-label={label}
            onKeyDown={onKeyDown}
            className="hk-glass hk-lit fixed z-50 w-[216px] max-h-[calc(100dvh-1rem)] overflow-y-auto p-1.5 rounded-pane animate-fade"
          >
            {shown.map(({ label: name, icon: Icon, onSelect, danger }) => (
              <button
                key={name}
                type="button"
                role="menuitem"
                onClick={() => {
                  close();
                  onSelect();
                }}
                className={`w-full flex items-center gap-[11px] px-[11px] min-h-[38px] rounded-menu-item text-left text-menu-item transition-colors hover:bg-rowon hover:shadow-row focus-visible:bg-rowon focus-visible:shadow-row focus-visible:!outline-none ${
                  danger ? "text-fix" : "text-ink"
                }`}
              >
                <Icon size={17} className={`shrink-0 ${danger ? "text-fix" : "text-glass-dim"}`} /> {name}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};
