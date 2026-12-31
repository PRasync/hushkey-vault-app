import React, { useEffect, useMemo, useState } from "react";
import {
  Activity, Download, Edit2, FileDown, Lock, LogIn, LogOut, Plus, RefreshCw, RotateCcw, Search, ShieldAlert, Trash2,
} from "lucide-react";
import DatabaseService, { type ActivityLogRow } from "../services/database";
import { useAuthStore } from "../stores/auth";
import { useItemStore } from "../stores/itemStore";
import { withNames } from "../utils/logNames";
import { ITEM_TYPES, typeInText } from "../components/itemTypes";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { cardClass } from "../components/ui/styles";

const ACTIONS: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  LOGIN: { label: "Unlocked", icon: LogIn, color: "text-acc" },
  LOCK: { label: "Locked", icon: Lock, color: "text-dim" },
  LOGOUT: { label: "Signed out", icon: LogOut, color: "text-dim" },
  FAILED_LOGIN: { label: "Failed try", icon: ShieldAlert, color: "text-fix" },
  SECURITY: { label: "Security", icon: ShieldAlert, color: "text-lamp" },
  CREATE: { label: "Added", icon: Plus, color: "text-ok" },
  UPDATE: { label: "Changed", icon: Edit2, color: "text-lamp" },
  DELETE: { label: "Deleted", icon: Trash2, color: "text-fix" },
  PERMANENT_DELETE: { label: "Deleted forever", icon: Trash2, color: "text-fix" },
  RESTORE: { label: "Restored", icon: RotateCcw, color: "text-ok" },
  EXPORT: { label: "Exported", icon: Download, color: "text-accent-violet" },
  SYNC: { label: "Synced", icon: RefreshCw, color: "text-accent-cyan" },
};
const describe = (action: string) =>
  ACTIONS[action] ?? { label: action.charAt(0) + action.slice(1).toLowerCase().replaceAll("_", " "), icon: Activity, color: "text-dim" };

/** "Created LOGIN item" -> "Created login item" */
const readable = (text: string) =>
  ITEM_TYPES.reduce((result, { type }) => result.replace(new RegExp(`\\b${type}\\b`, "g"), typeInText(type)), text);

/** A cell that starts like a formula would run in Excel */
const cell = (text: string) => `"${text.replace(/^(?=[=+\-@\t\r])/, "'").replaceAll('"', '""')}"`;

const PAGE = 50;

const AuditLogsSettings: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const [logs, setLogs] = useState<ActivityLogRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      await useItemStore.getState().loadItems(); // for the names
      const rows = await DatabaseService.getActivityLogs(userId, 1000);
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
    <div className="max-w-[var(--size-page)] mx-auto space-y-5">
      <PageHeader title="Activity" backTo="/settings" backLabel="Settings" />

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[12rem]">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim pointer-events-none" />
          <input
            type="search"
            aria-label="Search activity"
            placeholder="Search"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setLimit(PAGE); }}
            className="w-full h-9 pl-11 pr-3 bg-well shadow-well border border-divider rounded-control text-ink placeholder:text-dim focus:border-acc outline-none"
          />
        </div>
        <select
          aria-label="Show"
          value={action}
          onChange={(event) => { setAction(event.target.value); setLimit(PAGE); }}
          className="tap h-9 px-3 rounded-control bg-well shadow-well border border-divider text-button text-ink"
        >
          <option value="" className="bg-panel text-ink">Everything</option>
          {actions.map((name) => (
            <option key={name} value={name} className="bg-panel text-ink">
              {describe(name).label}
            </option>
          ))}
        </select>
        <Button onClick={download} disabled={found.length === 0}>
          <FileDown size={18} /> Save as CSV
        </Button>
      </div>

      {failed ? (
        <p role="alert" className={`${cardClass} p-5 text-fix`}>
          The activity cannot be loaded. Check your connection and open this page again.
        </p>
      ) : !logs ? (
        <Skeleton rows={8} />
      ) : found.length === 0 ? (
        <EmptyState title={logs.length === 0 ? "Nothing happened yet" : "Nothing matches"} />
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
                {isNewDay && <h2 className="pt-4 pb-2 text-body-strong text-ink">{day}</h2>}
                <div className="flex items-start gap-3 py-3 border-b border-divider">
                  <Icon size={18} className={`mt-1 shrink-0 ${color}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-body-strong text-ink">{label}</p>
                    <p className="text-body text-dim [overflow-wrap:anywhere]">{log.details}</p>
                  </div>
                  <time dateTime={log.created_at} className="mt-0.5 text-label text-dim tabular-nums whitespace-nowrap">
                    {time.toLocaleTimeString(undefined, { timeStyle: "short" })}
                  </time>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {found.length > limit && (
        <Button className="w-full" onClick={() => setLimit(limit + PAGE)}>
          Show more
        </Button>
      )}
    </div>
  );
};

export default AuditLogsSettings;
