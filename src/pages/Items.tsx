import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useItemStore } from '../stores/itemStore';
import { SiteIcon } from '../components/SiteIcon';
import { useVaultStore } from '../stores/vaultStore';
import { useData } from '../../App';
import { Plus, Search, Filter, Globe, CreditCard, StickyNote, Wifi, FileText, User, ArrowUpRight, Edit2, Share2, MoreVertical, Trash2, X, Landmark, RectangleHorizontal, Check, ChevronDown, Copy, Star, Files, FolderInput, Database, Server, Terminal, IdCard } from 'lucide-react';
import { Item, ItemType, Vault, Category } from '../../types';
import VaultModal from '../components/VaultModal';
import ShareModal from '../components/ShareModal';
import ConfirmationModal from '../components/ConfirmationModal';
import MoveToVaultModal from '../components/MoveToVaultModal';
import { Dialog } from "../components/ui/Dialog";
import { toastError } from "../stores/feedback";
import { ITEM_TYPES, ItemTypeIcon, ItemTypePicker, typeLabel } from "../components/itemTypes";

const ItemIcon = ({ item }: { item: Item }) => {
    const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;

    return (
        <div className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center overflow-hidden p-1 shrink-0">
            <SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} />} />
        </div>
    );
}

const Items: React.FC = () => {
    const { items, vaults, categories, loadItems, loadVaults, loadCategories, updateItem, deleteItem, toggleFavorite, isLoading, typeFilter, setTypeFilter } = useItemStore();
    const { deleteVault } = useVaultStore();
    const { settings } = useData();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const vaultFilter = searchParams.get('vault');

    useEffect(() => {
        loadVaults();
        loadCategories();
        loadItems(vaultFilter || undefined);
    }, [vaultFilter, loadVaults, loadCategories, loadItems]);

    // Modal & Menu State
    const [isVaultModalOpen, setIsVaultModalOpen] = useState(false);
    const [isTypeModalOpen, setIsTypeModalOpen] = useState(false);
    const [isFilterOpen, setIsFilterOpen] = useState(false);

    // Sharing
    const [isShareModalOpen, setIsShareModalOpen] = useState(false);
    const [shareTarget, setShareTarget] = useState<{ item: Item | Vault | null, type: 'item' | 'vault' }>({ item: null, type: 'item' });

    // Move to Vault
    const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
    const [moveItemId, setMoveItemId] = useState<string | null>(null);

    // Delete Confirmations
    const [deleteTarget, setDeleteTarget] = useState<{ id: string, type: 'item' | 'vault' } | null>(null);

    const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
    const [menuPosition, setMenuPosition] = useState<{ top: number, right: number, bottom?: number } | null>(null);
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const [copyTimer, setCopyTimer] = useState<number>(0);

    const filteredItems = useMemo(() => {
        let res = items.filter(i => !i.deletedAt); // Ensure no deleted items
        if (vaultFilter) {
            res = res.filter(i => i.vaultId === vaultFilter);
        }
        if (typeFilter !== 'ALL') {
            res = res.filter(i => i.type === typeFilter);
        }
        return res;
    }, [items, vaultFilter, typeFilter]);

    const activeMenuItem = useMemo(() => items.find(i => i.id === menuOpenId), [items, menuOpenId]);

    const groupedItems = useMemo(() => {
        if (!settings.groupItemsByCategory) return { 'All Items': filteredItems };

        const groups: Record<string, Item[]> = {};
        const uncategorized: Item[] = [];

        filteredItems.forEach(item => {
            if (item.categoryId) {
                const cat = categories.find(c => c.id === item.categoryId);
                const key = cat ? cat.name : 'Uncategorized';
                if (!groups[key]) groups[key] = [];
                groups[key].push(item);
            } else {
                uncategorized.push(item);
            }
        });

        // Sort keys logic if needed, but simply returning object
        const result: Record<string, Item[]> = {};

        // Add existing categories in order defined in categories to maintain sort order
        categories.forEach(cat => {
            if (groups[cat.name]) {
                result[cat.name] = groups[cat.name];
            }
        });

        // Add dynamic categories (if any existed that weren't in categories)
        Object.keys(groups).forEach(key => {
            if (!result[key] && key !== 'Uncategorized') result[key] = groups[key];
        });

        if (uncategorized.length > 0) {
            result['Uncategorized'] = uncategorized;
        }

        return result;

    }, [filteredItems, settings.groupItemsByCategory, categories]);

    const currentVault = vaultFilter ? vaults.find(v => v.id === vaultFilter) : null;
    const currentVaultName = currentVault ? currentVault.name : 'All Items';

    const openVaultModal = () => {
        setIsVaultModalOpen(true);
    };

    const openVaultShare = () => {
        if (currentVault) {
            setShareTarget({ item: currentVault, type: 'vault' });
            setIsShareModalOpen(true);
        }
    }

    const confirmDeleteVault = () => {
        if (vaultFilter) {
            setDeleteTarget({ id: vaultFilter, type: 'vault' });
        }
    };

    const handleConfirmDelete = () => {
        if (!deleteTarget) return;

        if (deleteTarget.type === 'vault') {
            deleteVault(deleteTarget.id);
            navigate('/vaults');
        } else {
            deleteItem(deleteTarget.id);
        }
        setDeleteTarget(null);
    };

    const handleAddItem = () => {
        setIsTypeModalOpen(true);
    };

    const selectItemType = (type: ItemType) => {
        setIsTypeModalOpen(false);
        navigate(`/items/new?type=${type}`);
    };

    const handleFilterSelect = (type: string) => {
        setTypeFilter(type);
        setIsFilterOpen(false);
    };

    const toggleMenu = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (menuOpenId === id) {
            closeMenu();
        } else {
            const rect = e.currentTarget.getBoundingClientRect();
            setMenuOpenId(id);

            const menuHeight = 350;
            const spaceBelow = window.innerHeight - rect.bottom;
            const shouldOpenUpward = spaceBelow < menuHeight;

            setMenuPosition({
                top: shouldOpenUpward ? undefined : rect.bottom + 8,
                bottom: shouldOpenUpward ? window.innerHeight - rect.top + 8 : undefined,
                right: window.innerWidth - rect.right
            });
        }
    };

    const closeMenu = () => {
        setMenuOpenId(null);
        setMenuPosition(null);
    }

    const handleCopy = (e: React.MouseEvent, text: string, fieldId: string) => {
        e.stopPropagation();
        if (!text) return;

        navigator.clipboard.writeText(text);
        setCopiedField(fieldId);

        const clearSeconds = settings.clipboardClearSeconds || 30;
        setCopyTimer(clearSeconds);

        const interval = setInterval(() => {
            setCopyTimer(prev => {
                if (prev <= 1) {
                    clearInterval(interval);
                    navigator.clipboard.writeText('');
                    setCopiedField(null);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        closeMenu();
    };

    const handleDuplicate = (e: React.MouseEvent, item: Item) => {
        e.stopPropagation();
        navigate('/items/new?type=' + item.type, {
            state: {
                duplicateData: {
                    ...item,
                    name: `${item.name} (Copy)`,
                    id: undefined,
                    createdAt: undefined,
                    lastUpdated: undefined
                }
            }
        });
        closeMenu();
    };

    const handleToggleFavorite = async (e: React.MouseEvent, item: Item) => {
        e.stopPropagation();
        try {
            await toggleFavorite(item.id);
        } catch (error) {
            console.error('Failed to toggle favorite:', error);
        }
        closeMenu();
    };

    const confirmDeleteItem = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        setDeleteTarget({ id, type: 'item' });
        closeMenu();
    };

    const handleEdit = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        navigate(`/items/${id}`, { state: { isEditing: true } });
        closeMenu();
    };

    const handleShareItem = (e: React.MouseEvent, item: Item) => {
        e.stopPropagation();
        setShareTarget({ item, type: 'item' });
        setIsShareModalOpen(true);
        closeMenu();
    }

    const handleMoveItem = (e: React.MouseEvent, itemId: string) => {
        e.stopPropagation();
        setMoveItemId(itemId);
        setIsMoveModalOpen(true);
        closeMenu();
    }

    const handleMoveToVault = async (newVaultId: string) => {
        if (!moveItemId) return;
        try {
            await updateItem(moveItemId, { vaultId: newVaultId });
            await loadItems(vaultFilter || undefined);
            setIsMoveModalOpen(false);
            setMoveItemId(null);
        } catch (error) {
            console.error('Failed to move item:', error);
            toastError('Failed to move item. Please try again.');
        }
    }

    const renderItemRow = (item: Item, idx: number, total: number) => (
        <div
            key={item.id}
            onClick={() => navigate(`/items/${item.id}`)}
            className="p-4 flex items-center justify-between hover:bg-gray-800/50 cursor-pointer transition-colors group relative border-b border-gray-800/50"
        >
            <div className="flex items-center gap-4">
                <ItemIcon item={item} />
                <div>
                    <h4 className="text-white font-medium text-sm md:text-base flex items-center gap-2">
                        {item.name}
                        {item.isFavorite && <Star size={12} className="text-yellow-500 fill-yellow-500" />}
                    </h4>
                    <div className="text-gray-400 text-xs md:text-sm flex items-center gap-2">
                        <span style={item.type === ItemType.NOTE ? { filter: 'blur(1.5px)' } : undefined}>
                            {item.type === ItemType.NOTE ? (item.data?.content?.slice(0, 30) || 'No content') :
                                item.type === ItemType.LOGIN ? item.data?.username :
                                    item.type === ItemType.WIFI ? item.data?.ssid :
                                        item.type === ItemType.DATABASE ? item.data?.databaseName :
                                            item.type === ItemType.SERVER ? (item.data?.hostname || item.data?.ip) :
                                                item.type === ItemType.SSH_KEY ? item.data?.host :
                                                    item.type === ItemType.BANK ? item.data?.accountNumber :
                                                        item.type === ItemType.FILE ? item.data?.fileName :
                                                            item.data?.username || '****'}
                        </span>
                        {item.folder && (
                            <>
                                <span className="w-1 h-1 bg-gray-600 rounded-full"></span>
                                <span>{item.folder}</span>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-1 md:gap-2">
                {/* Action Buttons - Visible on Mobile by default, hover on Desktop */}
                <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                    {(item.data?.password || item.data?.pin || item.data?.privateKey) && (
                        <button aria-label="Copy Secret"
                            className="tap p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
                            onClick={(e) => handleCopy(e, item.data?.password || item.data?.pin || item.data?.privateKey || '', `item-${item.id}`)}
                            title="Copy Secret"
                        >
                            {copiedField === `item-${item.id}` ? (
                                <div className="relative w-4 h-4 flex items-center justify-center">
                                    <svg className="absolute inset-0 -rotate-90" viewBox="0 0 16 16">
                                        <circle cx="8" cy="8" r="7" fill="none" stroke="#1f2937" strokeWidth="1.5" />
                                        <circle cx="8" cy="8" r="7" fill="none" stroke="#22c55e" strokeWidth="1.5" strokeDasharray="43.98" strokeDashoffset={43.98 * (1 - copyTimer / (settings.clipboardClearSeconds || 30))} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
                                    </svg>
                                    <span className="text-xs font-bold text-green-500">{copyTimer}</span>
                                </div>
                            ) : (
                                <Copy size={16} />
                            )}
                        </button>
                    )}
                    <button aria-label={item.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
                        className={`tap hidden md:block p-2 hover:bg-gray-700 rounded-lg transition-colors ${item.isFavorite ? 'text-yellow-500 hover:text-yellow-400' : 'text-gray-400 hover:text-white'}`}
                        onClick={(e) => handleToggleFavorite(e, item)}
                        title={item.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
                    >
                        <Star size={16} className={item.isFavorite ? 'fill-current' : ''} />
                    </button>
                </div>

                {/* Menu Button */}
                <button aria-label="More options"
                    className={`tap text-gray-400 hover:text-white p-2 rounded-lg hover:bg-gray-700 transition-colors ${menuOpenId === item.id ? 'bg-gray-700 text-white' : ''}`}
                    onClick={(e) => toggleMenu(e, item.id)}
                >
                    <MoreVertical size={18} />
                </button>
            </div>
        </div>
    );

    return (
        <div className="h-full flex flex-col" onClick={() => { setIsFilterOpen(false); closeMenu(); }}>
            <VaultModal
                isOpen={isVaultModalOpen}
                onClose={() => setIsVaultModalOpen(false)}
                vault={currentVault}
            />

            <ShareModal
                isOpen={isShareModalOpen}
                onClose={() => setIsShareModalOpen(false)}
                item={shareTarget.item}
                type={shareTarget.type}
            />

            <ConfirmationModal
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
                title={deleteTarget?.type === 'vault' ? "Delete Vault?" : "Delete Item?"}
                message={deleteTarget?.type === 'vault'
                    ? "This vault and all items within it will be moved to Trash. You can restore them later."
                    : "This item will be moved to Trash. You can restore it later."}
                confirmText="Move to Trash"
                type="warning"
            />

            <MoveToVaultModal
                isOpen={isMoveModalOpen}
                onClose={() => { setIsMoveModalOpen(false); setMoveItemId(null); }}
                onMove={handleMoveToVault}
                currentVaultId={moveItemId ? items.find(i => i.id === moveItemId)?.vaultId || '' : ''}
                vaults={vaults.filter(v => !v.deletedAt)}
            />

            {/* New Item Type Selection Modal - List View */}
            {isTypeModalOpen && (
        <ItemTypePicker onClose={() => setIsTypeModalOpen(false)} onSelect={selectItemType} />
      )}

            {/* Context Menu Portal (Fixed Position to break out of overflow) */}
            {activeMenuItem && menuPosition && (
                <div
                    className="fixed z-50 w-56 bg-gray-800 border border-gray-700 rounded-xl shadow-2xl overflow-hidden animate-fade-in origin-top-right"
                    style={{ top: menuPosition.top, bottom: menuPosition.bottom, right: menuPosition.right }}
                    onClick={(e) => e.stopPropagation()}
                >
                    {activeMenuItem.data?.username && (
                        <button onClick={(e) => handleCopy(e, activeMenuItem.data?.username || '', `menu-username-${activeMenuItem.id}`)} className="w-full text-left px-4 py-3 text-xs font-medium text-gray-300 hover:text-white hover:bg-gray-700 flex items-center gap-3">
                            <User size={14} /> Copy Username
                        </button>
                    )}
                    {(activeMenuItem.data?.password || activeMenuItem.data?.privateKey) && (
                        <button onClick={(e) => handleCopy(e, activeMenuItem.data?.password || activeMenuItem.data?.privateKey || '', `menu-password-${activeMenuItem.id}`)} className="w-full text-left px-4 py-3 text-xs font-medium text-gray-300 hover:text-white hover:bg-gray-700 flex items-center gap-3">
                            <Copy size={14} /> Copy {activeMenuItem.type === ItemType.SSH_KEY ? 'Private Key' : 'Password'}
                        </button>
                    )}
                    <div className="h-px bg-gray-700 my-1"></div>
                    <button onClick={(e) => handleEdit(e, activeMenuItem.id)} className="w-full text-left px-4 py-3 text-xs font-medium text-gray-300 hover:text-white hover:bg-gray-700 flex items-center gap-3">
                        <Edit2 size={14} /> Edit
                    </button>
                    <button onClick={(e) => handleShareItem(e, activeMenuItem)} className="w-full text-left px-4 py-3 text-xs font-medium text-gray-300 hover:text-white hover:bg-gray-700 flex items-center gap-3">
                        <Share2 size={14} /> Share
                    </button>
                    <button onClick={(e) => handleDuplicate(e, activeMenuItem)} className="w-full text-left px-4 py-3 text-xs font-medium text-gray-300 hover:text-white hover:bg-gray-700 flex items-center gap-3">
                        <Files size={14} /> Duplicate
                    </button>
                    <button onClick={(e) => handleToggleFavorite(e, activeMenuItem)} className="w-full text-left px-4 py-3 text-xs font-medium text-gray-300 hover:text-white hover:bg-gray-700 flex items-center gap-3">
                        <Star size={14} className={activeMenuItem.isFavorite ? 'fill-current text-yellow-500' : ''} /> {activeMenuItem.isFavorite ? 'Remove Favorite' : 'Add to Favorites'}
                    </button>
                    <button onClick={(e) => handleMoveItem(e, activeMenuItem.id)} className="w-full text-left px-4 py-3 text-xs font-medium text-gray-300 hover:text-white hover:bg-gray-700 flex items-center gap-3">
                        <FolderInput size={14} /> Move to...
                    </button>
                    <div className="h-px bg-gray-700 my-1"></div>
                    <button onClick={(e) => confirmDeleteItem(e, activeMenuItem.id)} className="w-full text-left px-4 py-3 text-xs font-medium text-red-400 hover:bg-red-900/20 flex items-center gap-3">
                        <Trash2 size={14} /> Delete
                    </button>
                </div>
            )}

            <div className="flex flex-col gap-4 mb-6">
                {/* Header Row */}
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-2xl font-bold text-white mb-1 flex items-center gap-2">
                            {currentVaultName}
                        </h2>
                        <p className="text-gray-400 text-sm">{filteredItems.length} items stored securely</p>
                    </div>

                    {/* Header Actions */}
                    <div className="flex items-center gap-2">
                        {/* Filter Dropdown */}
                        <div className="relative" onClick={e => e.stopPropagation()}>
                            <button
                                onClick={() => setIsFilterOpen(!isFilterOpen)}
                                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition ${typeFilter !== 'ALL' ? 'bg-primary-900/20 text-primary-400 border border-primary-500/30' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                            >
                                <Filter size={16} />
                                <span className="hidden md:inline">{typeFilter === 'ALL' ? 'Filter' : typeFilter.charAt(0) + typeFilter.slice(1).toLowerCase().replace('_', ' ')}</span>
                                <ChevronDown size={14} className={`transition-transform ${isFilterOpen ? 'rotate-180' : ''}`} />
                            </button>

                            {isFilterOpen && (
                                <div className="absolute top-full right-0 mt-2 w-48 bg-gray-900 border border-gray-800 rounded-xl shadow-xl z-30 overflow-hidden animate-fade-in">
                                    <button
                                        onClick={() => handleFilterSelect('ALL')}
                                        className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-800 text-gray-300 hover:text-white flex items-center justify-between"
                                    >
                                        All Items
                                        {typeFilter === 'ALL' && <Check size={14} className="text-primary-400" />}
                                    </button>
                                    <div className="h-px bg-gray-800 my-0.5"></div>
                                    {ITEM_TYPES.map(opt => (
                                        <button
                                            key={opt.type}
                                            onClick={() => handleFilterSelect(opt.type)}
                                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-800 text-gray-300 hover:text-white flex items-center justify-between"
                                        >
                                            <span className="flex items-center gap-2">
                                                <opt.icon size={14} className={opt.color} />
                                                {opt.label}
                                            </span>
                                            {typeFilter === opt.type && <Check size={14} className="text-primary-400" />}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Vault Actions */}
                        {vaultFilter ? (
                            <>
                                <div className="w-px h-6 bg-gray-800 mx-1"></div>
                                <button aria-label="Edit Vault"
                                    onClick={openVaultModal}
                                    className="tap p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors hidden md:block"
                                    title="Edit Vault"
                                >
                                    <Edit2 size={20} />
                                </button>
                                <button aria-label="Share Vault"
                                    onClick={openVaultShare}
                                    className="tap p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors hidden md:block"
                                    title="Share Vault"
                                >
                                    <Share2 size={20} />
                                </button>
                                <button aria-label="Delete Vault"
                                    onClick={confirmDeleteVault}
                                    className="tap p-2 text-gray-400 hover:text-red-400 hover:bg-red-900/10 rounded-lg transition-colors hidden md:block"
                                    title="Delete Vault"
                                >
                                    <Trash2 size={20} />
                                </button>

                                {/* Mobile Vault Menu */}
                                <button aria-label="More options" className="tap md:hidden p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg">
                                    <MoreVertical size={20} onClick={openVaultModal} />
                                </button>
                            </>
                        ) : null}

                        <button
                            onClick={handleAddItem}
                            className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-3 md:px-4 py-2 rounded-lg font-medium transition-colors shadow-lg ml-1 md:ml-2"
                        >
                            <Plus size={18} />
                            <span className="hidden md:inline">Add Item</span>
                        </button>
                    </div>
                </div>
            </div>

            <div className="flex-1 bg-gray-900/50 border border-gray-800 rounded-2xl overflow-hidden flex flex-col">
                {isLoading ? (
                    <div className="overflow-y-auto pb-20 md:pb-0">
                        {[...Array(8)].map((_, i) => (
                            <div key={i} className={`p-4 flex items-center justify-between animate-pulse ${i !== 7 ? 'border-b border-gray-800/50' : ''}`}>
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-full bg-gray-800"></div>
                                    <div>
                                        <div className="h-4 w-32 bg-gray-800 rounded mb-2"></div>
                                        <div className="h-3 w-24 bg-gray-800 rounded"></div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 bg-gray-800 rounded-lg"></div>
                                    <div className="w-8 h-8 bg-gray-800 rounded-lg hidden md:block"></div>
                                    <div className="w-8 h-8 bg-gray-800 rounded-lg"></div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8">
                        <div className="w-16 h-16 bg-gray-800 rounded-full flex items-center justify-center mb-4">
                            <Search size={32} />
                        </div>
                        <p className="text-lg font-medium text-gray-300">No items found</p>
                        <p className="text-sm mb-6">Try adjusting filters or add a new item.</p>
                        <button
                            onClick={handleAddItem}
                            className="text-primary-400 font-medium hover:underline"
                        >
                            Create new item
                        </button>
                    </div>
                ) : (
                    <div className="overflow-y-auto pb-20 md:pb-0" onScroll={closeMenu}>
                        {settings.groupItemsByCategory ? (
                            // Grouped List
                            Object.entries(groupedItems).map(([category, items]: [string, Item[]]) => (
                                <div key={category}>
                                    {category !== 'All Items' && (
                                        <div className="sticky top-0 z-10 bg-gray-950/90 backdrop-blur px-4 py-2 border-b border-gray-800 flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full ${categories.find(c => c.name === category)?.color || 'bg-gray-500'}`} />
                                            <h3 className="text-xs font-bold text-gray-400">{category}</h3>
                                            <span className="text-xs text-gray-400">({items.length})</span>
                                        </div>
                                    )}
                                    {items.map((item, idx) => renderItemRow(item, idx, items.length))}
                                </div>
                            ))
                        ) : (
                            // Flat List
                            filteredItems.map((item, idx) => renderItemRow(item, idx, filteredItems.length))
                        )}
                    </div>
                )}
            </div>

            {/* FAB for mobile - only show if not viewing a specific vault */}
            {!vaultFilter && (
                <button aria-label="Add"
                    onClick={handleAddItem}
                    className="md:hidden fixed bottom-20 right-4 w-14 h-14 bg-primary-600 text-white rounded-full shadow-xl flex items-center justify-center z-40 transition-transform active:scale-95"
                >
                    <Plus size={28} />
                </button>
            )}
        </div>
    );
};

export default Items;