import React from "react";
import { Plus, Search, type LucideIcon } from "lucide-react";
import { Button } from "./Button";

export interface CommandPlace {
  id: string;
  label: string;
  icon: LucideIcon;
  count?: number;
}

export interface CommandHint {
  label: string;
  key: string;
  onClick?: () => void;
}

export interface CommandBarProps {
  query: string;
  onQuery: (query: string) => void;
  scope?: string;
  onScope?: () => void;
  places: CommandPlace[];
  current?: string;
  onPlace: (id: string) => void;
  hints?: CommandHint[];
  onAdd?: () => void;
  onInputFocus?: () => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  placeholder?: string;
  expanded?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  query,
  onQuery,
  scope = "All vaults",
  onScope,
  places,
  current,
  onPlace,
  hints = [],
  onAdd,
  onInputFocus,
  onKeyDown,
  inputRef,
  placeholder = "Search or type a command",
  expanded = false,
  className = "",
  children,
}) => (
  <section
    aria-label="Vault"
    className={`hk-glass hk-cmd hk-lit ${className}`}
  >
    <div className="hk-bar">
      <Search size={20} className="shrink-0 text-acc" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={expanded}
        aria-label="Search or type a command"
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onFocus={onInputFocus}
        onKeyDown={onKeyDown}
        className="[&::-webkit-search-cancel-button]:hidden"
      />
      <Button
        type="button"
        onClick={onScope}
        title="Tab changes the vault"
        className="shrink-0"
      >
        {scope}
      </Button>
      <Button
        type="button"
        variant="primary"
        aria-label="New item"
        onClick={onAdd}
        className="shrink-0"
      >
        <Plus size={18} />
      </Button>
    </div>

    <nav aria-label="Main" className="hk-places">
      {places.map(({ id, label, icon: Icon, count }) => (
        <button
          key={id}
          type="button"
          aria-current={current === id ? "page" : undefined}
          onClick={() => onPlace(id)}
        >
          <Icon size={16} aria-hidden="true" />
          <span>{label}</span>
          {count ? <em>{count}</em> : null}
        </button>
      ))}
    </nav>

    {children && (
      <div className="hk-results overflow-y-auto">
        {children}
      </div>
    )}

    {hints.length > 0 && (
      <div className="hk-hints">
        {hints.map(({ label, key, onClick }) =>
          onClick ? (
            <button key={label} type="button" onClick={onClick}>
              <span>{label}</span>
              <kbd className="hk-key">{key}</kbd>
            </button>
          ) : (
            <span key={label}>
              {label}
              <kbd className="hk-key">{key}</kbd>
            </span>
          )
        )}
      </div>
    )}
  </section>
);
