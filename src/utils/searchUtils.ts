import { Item, Vault, ItemType } from '../../types';
import { ownFieldsText } from './ownFields';

/**
 * Search utility functions for testing and validation
 */

export interface SearchResult {
  items: Item[];
  vaults: Vault[];
  totalCount: number;
}

/**
 * Comprehensive search function that matches the SearchOverlay logic
 */
export function searchVault(query: string, items: Item[], vaults: Vault[]): SearchResult {
  if (!query.trim()) {
    return { items: [], vaults: [], totalCount: 0 };
  }

  const searchTerm = query.toLowerCase().trim();
  
  // Search items with comprehensive field matching
  const matchedItems = items.filter(item => {
    if (item.deletedAt || item.archivedAt) return false;
    
    // Search in name
    if (item.name.toLowerCase().includes(searchTerm)) return true;
    
    // Search in data fields based on item type
    const data = item.data;
    
    // Common fields across all types
    if (data.username?.toLowerCase().includes(searchTerm)) return true;
    if (data.content?.toLowerCase().includes(searchTerm)) return true;
    if (ownFieldsText(data).toLowerCase().includes(searchTerm)) return true;
    
    // Type-specific fields
    switch (item.type) {
      case ItemType.LOGIN:
        if (data.url?.toLowerCase().includes(searchTerm)) return true;
        break;
      case ItemType.WIFI:
        if (data.ssid?.toLowerCase().includes(searchTerm)) return true;
        break;
      case ItemType.BANK:
        if (data.bankName?.toLowerCase().includes(searchTerm)) return true;
        if (data.accountNumber?.toLowerCase().includes(searchTerm)) return true;
        if (data.website?.toLowerCase().includes(searchTerm)) return true;
        break;
      case ItemType.DATABASE:
        if (data.databaseName?.toLowerCase().includes(searchTerm)) return true;
        if (data.host?.toLowerCase().includes(searchTerm)) return true;
        break;
      case ItemType.SERVER:
        if (data.hostname?.toLowerCase().includes(searchTerm)) return true;
        if (data.ip?.toLowerCase().includes(searchTerm)) return true;
        break;
      case ItemType.SSH_KEY:
        if (data.host?.toLowerCase().includes(searchTerm)) return true;
        break;
      case ItemType.FILE:
        if (data.fileName?.toLowerCase().includes(searchTerm)) return true;
        break;
    }
    
    // Search in folder
    if (item.folder?.toLowerCase().includes(searchTerm)) return true;
    
    return false;
  }).slice(0, 8); // Limit to 8 items

  // Search vaults
  const matchedVaults = vaults.filter(vault => {
    if (vault.deletedAt) return false;
    return vault.name.toLowerCase().includes(searchTerm) ||
           vault.description?.toLowerCase().includes(searchTerm);
  }).slice(0, 4); // Limit to 4 vaults

  return {
    items: matchedItems,
    vaults: matchedVaults,
    totalCount: matchedItems.length + matchedVaults.length
  };
}
