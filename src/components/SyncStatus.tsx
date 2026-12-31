import React, { useEffect, useState } from 'react';
import { Cloud, CloudOff, RefreshCw, AlertCircle } from 'lucide-react';
import { syncWithServer, useConnectionStore } from '../stores/connection';

const SyncStatus: React.FC = () => {
  const { isOnline } = useConnectionStore();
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
      await syncWithServer();
    } catch (error) {
      console.error('Force sync failed:', error);
    }
  };

  const boxClass = "flex items-center gap-2 px-2.5 h-8 rounded-control text-label whitespace-nowrap";

  if (!isOnline) {
    return (
      <div role="status" className={`${boxClass} bg-hover text-lamp`}>
        <CloudOff size={16} />
        Offline{syncStatus.pending > 0 && `, ${syncStatus.pending} waiting`}
      </div>
    );
  }

  if (syncStatus.syncing) {
    return (
      <div className={`${boxClass} text-dim`}>
        <RefreshCw size={16} className="animate-spin" /> Syncing
      </div>
    );
  }

  if (syncStatus.pending > 0) {
    return (
      <button
        onClick={handleForceSync}
        className={`tap ${boxClass} bg-fixbg text-fix hover:brightness-110 transition-[filter]`}
      >
        <AlertCircle size={16} />
        {syncStatus.failed > 0 ? `${syncStatus.pending} not synced. Retry` : `${syncStatus.pending} waiting`}
      </button>
    );
  }

  // All is well: on a phone the icon is enough
  return (
    <div className="flex items-center gap-2 text-label text-dim" title="Synced">
      <Cloud size={18} className="text-ok" /> <span className="sr-only md:not-sr-only">Synced</span>
    </div>
  );
};

export default SyncStatus;
