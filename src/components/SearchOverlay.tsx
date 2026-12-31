import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Search, X, Folder, Star } from 'lucide-react';
import { Item, Vault } from '../../types';
import { searchVault } from '../utils/searchUtils';
import { itemSummary } from '../utils/itemSummary';
import { ItemTypeIcon } from "./itemTypes";
import { Dialog } from "./ui/Dialog";
import { IconButton } from "./ui/IconButton";

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  items: Item[];
  vaults: Vault[];
}

const SearchOverlay: React.FC<SearchOverlayProps> = ({ isOpen, onClose, items, vaults }) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Filter and search logic using utility function
  const searchResults = useMemo(() => {
    return searchVault(query, items, vaults);
  }, [query, items, vaults]);

  const totalResults = searchResults.totalCount;

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => Math.min(prev + 1, totalResults - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => Math.max(prev - 1, 0));
          break;
        case 'Enter':
          e.preventDefault();
          if (totalResults === 0) break;
          // A real click, so that a form can ask about unsaved text
          resultsRef.current?.querySelector<HTMLElement>('[data-selected="true"]')?.click();
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedIndex, totalResults]);

  // Reset selection when results change
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Auto-scroll selected item into view
  useEffect(() => {
    resultsRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const close = () => {
    setQuery('');
    onClose();
  };

  if (!isOpen) return null;

  const row = (selected: boolean) =>
    `flex items-center gap-3 min-h-[54px] px-3 py-2 rounded-control text-left transition-colors ${
      selected ? "bg-rowon shadow-row" : "hover:bg-hover"
    }`;
  const heading = "px-3 pt-2.5 pb-1.5 text-label font-semibold text-glass-dim";

  return (
    <Dialog label="Search" top glass onClose={close} className="max-w-[var(--size-palette)]">
      <div className="flex items-center gap-2 pr-3.5">
        <input
          data-autofocus
          type="search"
          aria-label="Search items and vaults"
          placeholder="Search items and vaults"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 min-w-0 h-[68px] pl-[26px] bg-transparent text-search text-ink caret-acc placeholder:text-glass-dim outline-none focus-visible:!shadow-none [&::-webkit-search-cancel-button]:hidden"
        />
        <IconButton label="Close" onClick={close}><X size={20} /></IconButton>
      </div>

      {/* Results */}
      <div ref={resultsRef} className="overflow-y-auto p-2 border-t border-divider">
        {!query.trim() ? (
          <div className="px-6 py-8 text-center text-glass-dim">
            <Search size={28} className="mx-auto mb-3 opacity-60" />
            <p>Type a name, website or username</p>
          </div>
        ) : totalResults === 0 ? (
          <div className="px-6 py-8 text-center text-glass-dim">
            <Search size={28} className="mx-auto mb-3 opacity-60" />
            <p role="status">Nothing found for “{query}”</p>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {/* Vaults section */}
            {searchResults.vaults.length > 0 && (
              <>
                <h3 className={heading}>Vaults ({searchResults.vaults.length})</h3>
                {searchResults.vaults.map((vault, index) => (
                  <Link
                    key={vault.id}
                    to={`/items?vault=${vault.id}`}
                    data-selected={selectedIndex === index}
                    onClick={close}
                    className={row(selectedIndex === index)}
                  >
                    <span className="hk-ibox"><Folder size={16} /></span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-body-strong text-ink truncate">{vault.name}</span>
                        {vault.isShared && (
                          <span className="px-1.5 rounded-tag bg-hover text-label text-acc">Shared</span>
                        )}
                      </div>
                      <p className="text-label text-glass-dim truncate">
                        {vault.itemCount === 1 ? '1 item' : `${vault.itemCount} items`}{vault.description && `, ${vault.description}`}
                      </p>
                    </div>
                  </Link>
                ))}
              </>
            )}

            {/* Items section */}
            {searchResults.items.length > 0 && (
              <>
                <h3 className={heading}>Items ({searchResults.items.length})</h3>
                {searchResults.items.map((item, index) => {
                  const resultIndex = searchResults.vaults.length + index;
                  return (
                    <Link
                      key={item.id}
                      to={`/items/${item.id}`}
                      data-selected={selectedIndex === resultIndex}
                      onClick={close}
                      className={row(selectedIndex === resultIndex)}
                    >
                      <span className="hk-ibox"><ItemTypeIcon type={item.type} size={16} /></span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-body-strong text-ink truncate">{item.name}</span>
                          {item.isFavorite && (
                            <Star size={12} className="text-lamp fill-current shrink-0" />
                          )}
                        </div>
                        <p className="text-label text-glass-dim truncate">
                          {itemSummary(item)}
                          {item.folder && `, ${item.folder}`}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </>
            )}
          </div>
        )}
      </div>

      {/* Footer with keyboard shortcuts */}
      {totalResults > 0 && (
        <div className="hidden md:flex items-center gap-1 h-[46px] pl-3 pr-3.5 border-t border-divider text-label text-glass-dim">
          <span className="flex items-center gap-[7px] px-2 font-medium"><kbd className="hk-key">↑↓</kbd> Navigate</span>
          <span className="flex items-center gap-[7px] px-2 font-medium"><kbd className="hk-key">Enter</kbd> Select</span>
          <span className="flex items-center gap-[7px] px-2 font-medium"><kbd className="hk-key">Esc</kbd> Close</span>
          <span role="status" className="ml-auto">{totalResults} result{totalResults !== 1 ? 's' : ''}</span>
        </div>
      )}
    </Dialog>
  );
};

export default SearchOverlay;