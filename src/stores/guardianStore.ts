/**
 * Guardian Store - Security scanning state management
 * Handles security scans, findings, and scan history
 */

import { create } from 'zustand';
import { supabase } from '../supabaseClient';
import { runSecurityScan, runBreachCheck, ScanResult } from '../services/guardianScanner';
import type { Item } from '../../types';
import { clearOnLock } from './clearOnLock';

interface GuardianFinding {
  id: string;
  scanId: string;
  userId: string;
  itemId: string;
  findingType: string;
  severity: string;
  details: any;
  resolved: boolean;
  resolvedAt?: string;
  createdAt: string;
}

interface GuardianState {
  isScanning: boolean;
  /** Percent. Null while the end is not known. */
  scanProgress: number | null;
  lastScan: (ScanResult & { scanDate?: string }) | null;
  findings: GuardianFinding[];
  compromisedCount: number;
  /** The last breach check: never done, or how many it could not check */
  breachCheck: null | { unchecked: number };
  error: string | null;
}

interface GuardianActions {
  startScan: (userId: string, items: Item[]) => Promise<void>;
  startBreachCheck: (userId: string, items: Item[]) => Promise<void>;
  fetchLatestScan: (userId: string) => Promise<void>;
  fetchFindings: (userId: string) => Promise<void>;
  resolveFindings: (findingIds: string[]) => Promise<void>;
}

export const useGuardianStore = create<GuardianState & GuardianActions>((set, get) => ({
  isScanning: false,
  scanProgress: null,
  lastScan: null,
  findings: [],
  compromisedCount: 0,
  breachCheck: null,
  error: null,

  async startScan(userId: string, items: Item[]) {
    set({ isScanning: true, scanProgress: null, error: null });

    try {
      const result = await runSecurityScan(userId, items);
      set({ isScanning: false, lastScan: { ...result, scanDate: new Date().toISOString() } });
      
      // Fetch updated findings
      await get().fetchFindings(userId);
    } catch (error) {
      console.error('Failed to run security scan:', error);
      set({ 
        isScanning: false, 
        scanProgress: null,
        error: 'The scan did not finish. Please try again.' 
      });
    }
  },

  async startBreachCheck(userId: string, items: Item[]) {
    set({ isScanning: true, scanProgress: 0, error: null });
    
    try {
      const result = await runBreachCheck(userId, items, (current, total) => {
        set({ scanProgress: Math.round((current / total) * 100) });
      });
      
      // Fetch updated findings and scan
      await get().fetchFindings(userId);
      await get().fetchLatestScan(userId);
      set({
        isScanning: false,
        scanProgress: null,
        breachCheck: { unchecked: result.unchecked },
      });
    } catch (error) {
      console.error('Failed to run breach check:', error);
      set({ 
        isScanning: false, 
        scanProgress: null,
        error: error instanceof Error ? error.message : 'Failed to complete breach check'
      });
    }
  },

  async fetchLatestScan(userId: string) {
    try {
      const { data, error } = await supabase
        .from('guardian_scans')
        .select('*')
        .eq('user_id', userId)
        .order('scan_date', { ascending: false })
        .limit(1)
        .single();
      
      if (error) throw error;
      
      if (data) {
        set({
          lastScan: {
            scanId: data.id,
            totalItems: data.total_items_scanned,
            weakCount: data.weak_passwords_count,
            reusedCount: data.reused_passwords_count,
            compromisedCount: data.compromised_passwords_count || 0,
            securityScore: 0,
            weakItems: [],
            reusedItems: [],
            compromisedItems: [],
            duration: data.scan_duration_ms,
            scanDate: data.scan_date
          }
        });
      }
    } catch (error) {
      console.error('Failed to fetch latest scan:', error);
    }
  },

  async fetchFindings(userId: string) {
    try {
      const { data: breachScans } = await supabase
        .from('guardian_scans')
        .select('scan_type')
        .eq('user_id', userId)
        .in('scan_type', ['breach_check', 'breach_check_partial'])
        .order('scan_date', { ascending: false })
        .limit(1);
      const last = breachScans?.[0];
      if (last && !get().breachCheck) {
        // The number is not stored, only that some are missing
        set({ breachCheck: { unchecked: last.scan_type === 'breach_check' ? 0 : 1 } });
      }

      const { data, error } = await supabase
        .from('guardian_findings')
        .select('*')
        .eq('user_id', userId)
        .eq('resolved', false)
        .eq('obsolete', false)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const findings: GuardianFinding[] = (data || []).map(f => ({
        id: f.id,
        scanId: f.scan_id,
        userId: f.user_id,
        itemId: f.item_id,
        findingType: f.finding_type,
        severity: f.severity,
        details: f.details,
        resolved: f.resolved,
        resolvedAt: f.resolved_at,
        createdAt: f.created_at
      }));
      
      const compromisedCount = findings.filter(f => f.findingType === 'compromised').length;
      set({ findings, compromisedCount });
    } catch (error) {
      console.error('Failed to fetch findings:', error);
    }
  },

  async resolveFindings(findingIds: string[]) {
    try {
      const { error } = await supabase
        .from('guardian_findings')
        .update({ 
          resolved: true, 
          resolved_at: new Date().toISOString() 
        })
        .in('id', findingIds);
      
      if (error) throw error;
      
      // Update local state
      set(state => ({
        findings: state.findings.filter(f => !findingIds.includes(f.id))
      }));
    } catch (error) {
      console.error('Failed to resolve findings:', error);
      throw error;
    }
  }
}));

clearOnLock(useGuardianStore, { lastScan: null, findings: [], compromisedCount: 0, breachCheck: null });
