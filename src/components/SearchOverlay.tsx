import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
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
  const navigate = useNavigate();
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
          handleSelectResult(selectedIndex);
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

  const handleSelectResult = (index: number) => {
    if (index < searchResults.vaults.length) {
      // Navigate to vault
      const vault = searchResults.vaults[index];
      navigate(`/items?vault=${vault.id}`);
    } else {
      // Navigate to item
      const itemIndex = index - searchResults.vaults.length;
      const item = searchResults.items[itemIndex];
      navigate(`/items/${item.id}`);
    }
    setQuery('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <Dialog label="Search" top onClose={() => { setQuery(''); onClose(); }} className="max-w-2xl">
          <div className="flex items-center gap-3 pl-4 pr-2 py-2 border-b border-gray-800">
            <Search className="text-gray-400 shrink-0" size={20} />
            <input
              data-autofocus
              type="search"
              aria-label="Search items and vaults"
              placeholder="Search items and vaults"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 min-w-0 h-11 bg-transparent text-white placeholder-gray-400 text-lg outline-none focus-visible:!shadow-none [&::-webkit-search-cancel-button]:hidden"
            />
            <IconButton label="Close" onClick={() => { setQuery(''); onClose(); }}><X size={20} /></IconButton>
          </div>

          {/* Results */}
          <div 
            ref={resultsRef}
            className="overflow-y-auto custom-scrollbar"
          >
            {!query.trim() ? (
              <div className="p-6 md:p-8 text-center text-gray-400">
                <Search size={32} className="mx-auto mb-3 opacity-50" />
                <p className="text-sm">Type a name, website or username</p>
              </div>
            ) : totalResults === 0 ? (
              <div className="p-6 md:p-8 text-center text-gray-400">
                <Search size={32} className="mx-auto mb-3 opacity-50" />
                <p className="text-sm" role="status">Nothing found for “{query}”</p>
              </div>
            ) : (
              <div className="py-2">
                {/* Vaults section */}
                {searchResults.vaults.length > 0 && (
                  <>
                    <div className="px-4 py-2 text-xs font-semibold text-gray-400">
                      Vaults ({searchResults.vaults.length})
                    </div>
                    {searchResults.vaults.map((vault, index) => (
                      <button
                        key={vault.id}
                        data-selected={selectedIndex === index}
                        onClick={() => handleSelectResult(index)}
                        className={`w-full flex items-center gap-3 px-4 md:px-4 py-3 text-left transition-colors ${
                          selectedIndex === index 
                            ? 'bg-primary-600/30' 
                            : 'hover:bg-gray-800/50 active:bg-gray-800'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center shrink-0">
                          <Folder size={16} className="text-gray-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-white truncate">{vault.name}</span>
                            {vault.isShared && (
                              <span className="px-1.5 py-0.5 bg-primary-900/30 text-primary-300 text-xs font-bold rounded">
                                Shared
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-400 truncate">
                            {vault.itemCount === 1 ? '1 item' : `${vault.itemCount} items`}{vault.description && `, ${vault.description}`}
                          </p>
                        </div>
                      </button>
                    ))}
                  </>
                )}

                {/* Items section */}
                {searchResults.items.length > 0 && (
                  <>
                    <div className="px-4 py-2 text-xs font-semibold text-gray-400">
                      Items ({searchResults.items.length})
                    </div>
                    {searchResults.items.map((item, index) => {
                      const resultIndex = searchResults.vaults.length + index;
                      return (
                        <button
                          key={item.id}
                          data-selected={selectedIndex === resultIndex}
                          onClick={() => handleSelectResult(resultIndex)}
                          className={`w-full flex items-center gap-3 px-4 md:px-4 py-3 text-left transition-colors ${
                            selectedIndex === resultIndex 
                              ? 'bg-primary-600/30' 
                              : 'hover:bg-gray-800/50 active:bg-gray-800'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center shrink-0">
                            <ItemTypeIcon type={item.type} size={16} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-white truncate">{item.name}</span>
                              {item.isFavorite && (
                                <Star size={12} className="text-yellow-500 fill-yellow-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-gray-400 truncate">
                              {itemSummary(item)}
                              {item.folder && `, ${item.folder}`}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Footer with keyboard shortcuts */}
          {totalResults > 0 && (
            <div className="hidden md:block px-4 py-3 border-t border-gray-800">
              <div className="flex items-center justify-between text-xs text-gray-400">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 bg-gray-800 rounded text-xs">↑↓</kbd>
                    Navigate
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 bg-gray-800 rounded text-xs">Enter</kbd>
                    Select
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 bg-gray-800 rounded text-xs">Esc</kbd>
                    Close
                  </span>
                </div>
                <span role="status">{totalResults} result{totalResults !== 1 ? 's' : ''}</span>
              </div>
            </div>
          )}
    </Dialog>
  );
};

export default SearchOverlay;