import React, { useEffect, useMemo, useState } from "react";
import {
  Activity, Download, Edit2, FileDown, Lock, LogIn, LogOut, Plus, RefreshCw, RotateCcw, Search, ShieldAlert, Trash2,
} from "lucide-react";
import DatabaseService from "../services/database";
import { useAuthStore } from "../stores/auth";
import { useItemStore } from "../stores/itemStore";
import { withNames } from "../utils/logNames";
import { ITEM_TYPES, typeInText } from "../components/itemTypes";
import { PageHeader } from "../components/ui/PageHeader";

const ACTIONS: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  LOGIN: { label: "Unlocked", icon: LogIn, color: "text-blue-400" },
  LOCK: { label: "Locked", icon: Lock, color: "text-gray-300" },
  LOGOUT: { label: "Signed out", icon: LogOut, color: "text-gray-300" },
  FAILED_LOGIN: { label: "Failed try", icon: ShieldAlert, color: "text-red-400" },
  SECURITY: { label: "Security", icon: ShieldAlert, color: "text-amber-400" },
  CREATE: { label: "Added", icon: Plus, color: "text-green-400" },
  UPDATE: { label: "Changed", icon: Edit2, color: "text-amber-400" },
  DELETE: { label: "Deleted", icon: Trash2, color: "text-red-400" },
  PERMANENT_DELETE: { label: "Deleted forever", icon: Trash2, color: "text-red-400" },
  RESTORE: { label: "Restored", icon: RotateCcw, color: "text-green-400" },
  EXPORT: { label: "Exported", icon: Download, color: "text-purple-400" },
  SYNC: { label: "Synced", icon: RefreshCw, color: "text-cyan-400" },
};
const describe = (action: string) =>
  ACTIONS[action] ?? { label: action.charAt(0) + action.slice(1).toLowerCase().replaceAll("_", " "), icon: Activity, color: "text-gray-300" };

/** "Created LOGIN item" -> "Created login item" */
const readable = (text: string) =>
  ITEM_TYPES.reduce((result, { type }) => result.replace(new RegExp(`\\b${type}\\b`, "g"), typeInText(type)), text);

/** A cell that starts like a formula would run in Excel */
const cell = (text: string) => `"${text.replace(/^(?=[=+\-@\t\r])/, "'").replaceAll('"', '""')}"`;

const PAGE = 50;

interface Log { id: string; action: string; details: string; created_at: string }

const AuditLogsSettings: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      await useItemStore.getState().loadItems(); // for the names
      const rows = (await DatabaseService.getActivityLogs(userId, 1000)) as Log[];
      setLogs(withNames(rows).map((log) => ({ ...log, details: readable(log.details) })));
    };
    load().catch((error) => {
      console.error("Error loading logs:", error);
      setFailed(true);
    });
  }, [userId]);

  const found = useMemo(() => {
    const text = search.trim().toLowerCase();
    return (logs ?? []).filter(
      (log) =>
        (!action || log.action === action) &&
        (!text || `${describe(log.action).label} ${log.details}`.toLowerCase().includes(text))
    );
  }, [logs, search, action]);
  const actions = [...new Set((logs ?? []).map((log) => log.action))];

  const download = () => {
    const rows = [["Time", "Action", "Details"], ...found.map((log) => [new Date(log.created_at).toISOString(), describe(log.action).label, log.details])];
    const url = URL.createObjectURL(new Blob([rows.map((row) => row.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `hushkey-activity-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  let lastDay = "";
  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <PageHeader title="Activity" backTo="/settings" backLabel="Settings" />

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[12rem]">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input
            type="search"
            aria-label="Search activity"
            placeholder="Search"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setLimit(PAGE); }}
            className="w-full h-11 pl-11 pr-3 bg-gray-900 border border-gray-700 rounded-xl text-white placeholder-gray-400 focus:border-primary-500 outline-none"
          />
        </div>
        <select
          aria-label="Show"
          value={action}
          onChange={(event) => { setAction(event.target.value); setLimit(PAGE); }}
          className="h-11 px-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm font-medium"
        >
          <option value="">Everything</option>
          {actions.map((name) => <option key={name} value={name}>{describe(name).label}</option>)}
        </select>
        <button
          onClick={download}
          disabled={found.length === 0}
          className="h-11 px-4 rounded-xl bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 transition-colors"
        >
          <FileDown size={18} /> Save as CSV
        </button>
      </div>

      {failed ? (
        <p role="alert" className="p-5 rounded-2xl bg-gray-900 border border-gray-800 text-gray-300">
          The activity cannot be loaded. Check your connection and open this page again.
        </p>
      ) : !logs ? (
        <div className="space-y-2" aria-label="Loading">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-16 bg-gray-900 rounded-xl animate-pulse" />)}
        </div>
      ) : found.length === 0 ? (
        <p className="p-5 rounded-2xl bg-gray-900 border border-gray-800 text-gray-300">
          {logs.length === 0 ? "Nothing happened yet." : "Nothing matches."}
        </p>
      ) : (
        <ol>
          {found.slice(0, limit).map((log) => {
            const { label, icon: Icon, color } = describe(log.action);
            const time = new Date(log.created_at);
            const day = time.toLocaleDateString(undefined, { dateStyle: "full" });
            const isNewDay = day !== lastDay;
            lastDay = day;
            return (
              <li key={log.id}>
                {isNewDay && <h2 className="pt-4 pb-2 font-bold text-white">{day}</h2>}
                <div className="flex items-start gap-3 py-3 border-b border-gray-850">
                  <Icon size={18} className={`mt-1 shrink-0 ${color}`} />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-white">{label}</p>
                    <p className="text-sm text-gray-300 [overflow-wrap:anywhere]">{log.details}</p>
                  </div>
                  <time dateTime={log.created_at} className="mt-0.5 text-sm text-gray-400 tabular-nums whitespace-nowrap">
                    {time.toLocaleTimeString(undefined, { timeStyle: "short" })}
                  </time>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {found.length > limit && (
        <button onClick={() => setLimit(limit + PAGE)} className="w-full h-11 rounded-xl bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white font-medium">
          Show more
        </button>
      )}
    </div>
  );
};

export default AuditLogsSettings;
