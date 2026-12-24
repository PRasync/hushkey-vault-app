/**
 * Reuse Detector Service
 * Detects password reuse across vault items. Nothing leaves the device.
 */

import type { Item } from '../../types';

export interface ReuseGroup {
  itemIds: string[];
  count: number;
  severity: 'medium' | 'high' | 'critical';
}

export function detectReusedPasswords(items: Item[]): ReuseGroup[] {
  const passwordMap = new Map<string, string[]>();
  
  for (const item of items) {
    if (item.data?.password) {
      const itemIds = passwordMap.get(item.data.password) ?? [];
      passwordMap.set(item.data.password, [...itemIds, item.id]);
    }
  }
  
  const reuseGroups: ReuseGroup[] = [];
  
  for (const itemIds of passwordMap.values()) {
    if (itemIds.length > 1) {
      let severity: 'medium' | 'high' | 'critical';
      if (itemIds.length === 2) severity = 'medium';
      else if (itemIds.length <= 4) severity = 'high';
      else severity = 'critical';
      
      reuseGroups.push({ itemIds, count: itemIds.length, severity });
    }
  }
  
  return reuseGroups;
}
