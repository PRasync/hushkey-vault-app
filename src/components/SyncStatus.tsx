import React, { useEffect, useState } from 'react';
import { Cloud, CloudOff, RefreshCw, AlertCircle } from 'lucide-react';
import { useVaultStore } from '../stores/vaultStore';

const SyncStatus: React.FC = () => {
  const { isOnline } = useVaultStore();
  const [syncStatus, setSyncStatus] = useState({ pending: 0, failed: 0, syncing: false });

  useEffect(() => {
    const updateStatus = async () => {
      const { default: SyncService } = await import('../services/syncService');
      const status = await SyncService.getSyncStatus();
      setSyncStatus(status);
    };

    updateStatus();
    const interval = setInterval(updateStatus, 3000);
    return () => clearInterval(interval);
  }, [isOnline]);

  const handleForceSync = async () => {
    if (!isOnline) return;
    try {
      // Import vault store to trigger full sync
      const { useVaultStore } = await import('../stores/vaultStore');
      await useVaultStore.getState().syncWithServer();
    } catch (error) {
      console.error('Force sync failed:', error);
    }
  };

  const boxClass = "flex items-center gap-2 px-3 h-9 border rounded-lg text-xs whitespace-nowrap";

  if (!isOnline) {
    return (
      <div role="status" className={`${boxClass} bg-yellow-900/20 border-yellow-500/30 text-yellow-400`}>
        <CloudOff size={16} />
        Offline{syncStatus.pending > 0 && `, ${syncStatus.pending} waiting`}
      </div>
    );
  }

  if (syncStatus.syncing) {
    return (
      <div className={`${boxClass} bg-blue-900/20 border-blue-500/30 text-blue-400`}>
        <RefreshCw size={16} className="animate-spin" /> Syncing
      </div>
    );
  }

  if (syncStatus.pending > 0) {
    return (
      <button
        onClick={handleForceSync}
        className={`tap ${boxClass} bg-orange-900/20 border-orange-500/30 text-orange-400 hover:bg-orange-900/40 transition-colors`}
      >
        <AlertCircle size={16} />
        {syncStatus.failed > 0 ? `${syncStatus.pending} not synced. Retry` : `${syncStatus.pending} waiting`}
      </button>
    );
  }

  // All is well: on a phone the icon is enough
  return (
    <div className="flex items-center gap-2 text-xs text-green-400" title="Synced">
      <Cloud size={18} /> <span className="sr-only md:not-sr-only">Synced</span>
    </div>
  );
};

export default SyncStatus;
