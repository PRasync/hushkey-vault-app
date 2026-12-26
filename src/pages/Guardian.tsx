import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, Calendar, Check, ChevronRight, Copy, FileText, HardDrive, History, Scan, ShieldAlert, ShieldCheck,
  Smartphone,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import DatabaseService from "../services/database";
import EncryptionService from "../services/encryption";
import { analyzePassword } from "../services/passwordAnalyzer";
import { useAuthStore } from "../stores/auth";
import { useBackupStore } from "../stores/backupStore";
import { ask, toast, toastError } from "../stores/feedback";
import { useGuardianStore } from "../stores/guardianStore";
import { useItemStore } from "../stores/itemStore";
import { formatRelativeDate } from "../utils/dateUtils";
import { ItemTypeIcon, typeBar, typeLabel } from "../components/itemTypes";
import { FindingsManager } from "../components/FindingsManager";
import { PasswordGenerator } from "../components/guardian/PasswordGenerator";
import { ScanDialog, ScanProgress, ScanType } from "../components/guardian/ScanDialogs";
import { Topic, TOPICS } from "../components/guardian/topics";
import { Skeleton } from "../components/ui/Skeleton";
import type { Item } from "../../types";
import { Button } from "../components/ui/Button";
import { Tabs } from "../components/ui/Tabs";
import { BackLink } from "../components/ui/PageHeader";
import { cardClass } from "../components/ui/styles";

// Holds the chart library, which nothing else needs
const ScanHistory = React.lazy(() =>
  import("../components/ScanHistory").then((module) => ({ default: module.ScanHistory }))
);

const DAY = 24 * 60 * 60 * 1000;

const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** When a password was set. The item itself also changes for other reasons. */
const passwordDate = (item: Item) => new Date(item.data.passwordLastModified || item.lastUpdated).getTime();

interface Expiring { item: Item; what: string; days: number }

function readExpiry(item: Item): Omit<Expiring, "item" | "days"> & { date: number } | null {
  if (item.type === "CARD" && item.data?.expiry) {
    const [month, year] = item.data.expiry.split("/").map(Number);
    // Valid until the last day of the month
    if (month && year) return { what: "Card", date: new Date(2000 + (year % 100), month, 1).getTime() - DAY };
  }
  if (item.type === "ID_CARD" && item.data?.validTill) {
    const date = Date.parse(item.data.validTill);
    if (!isNaN(date)) return { what: "ID", date };
  }
  if (item.data?.password && item.data.passwordExpiryInterval) {
    return { what: "Password", date: passwordDate(item) + item.data.passwordExpiryInterval * DAY };
  }
  return null;
}

function analyse(items: Item[]) {
  const withPassword = items.filter((item) => item.data?.password);
  const results = withPassword.map((item) => ({ item, ...analyzePassword(item.data.password!) }));
  const groups = new Map<string, Item[]>();
  for (const item of withPassword) {
    groups.set(item.data.password!, [...(groups.get(item.data.password!) ?? []), item]);
  }
  const types = new Map<string, number>();
  for (const item of items) types.set(item.type, (types.get(item.type) ?? 0) + 1);

  return {
    passwords: withPassword.length,
    score: results.length ? Math.round(results.reduce((sum, { score }) => sum + score, 0) / results.length) : null,
    strengths: {
      weak: results.filter(({ strength }) => strength === "weak").length,
      medium: results.filter(({ strength }) => strength === "medium").length,
      strong: results.filter(({ strength }) => strength === "strong").length,
    },
    weak: results.filter(({ strength }) => strength === "weak"),
    reused: [...groups.values()].filter((group) => group.length > 1),
    old: withPassword.filter((item) => Date.now() - passwordDate(item) > 365 * DAY),
    expiring: items
      .flatMap((item): Expiring[] => {
        const expiry = readExpiry(item);
        const days = expiry ? Math.ceil((expiry.date - Date.now()) / DAY) : Infinity;
        return expiry && days < 90 ? [{ item, what: expiry.what, days }] : [];
      })
      .sort((a, b) => a.days - b.days),
    types: [...types].sort((a, b) => b[1] - a[1]),
  };
}

const daysText = (days: number) =>
  days < 0 ? `Ended ${count(-days, "day")} ago` : days === 0 ? "Ends today" : `${count(days, "day")} left`;

// --- Parts ---

type Tone = "bad" | "warn" | "good" | "plain";
const TONES: Record<Tone, { card: string; icon: string }> = {
  bad: { card: "border-red-500/60 bg-red-950/40", icon: "text-red-400" },
  warn: { card: "border-amber-500/50 bg-amber-950/30", icon: "text-amber-400" },
  good: { card: "border-gray-800 bg-gray-900", icon: "text-green-400" },
  plain: { card: "border-gray-800 bg-gray-900", icon: "text-gray-300" },
};

const Card: React.FC<{
  topic: Topic;
  value: React.ReactNode;
  note: string;
  tone: Tone;
  icon: React.ElementType;
  onOpen: () => void;
}> = ({ topic, value, note, tone, icon: Icon, onOpen }) => (
  <div className={`relative rounded-2xl border transition-colors hover:border-gray-600 ${TONES[tone].card}`}>
    <button onClick={onOpen} className="w-full h-full p-4 md:p-5 text-left rounded-2xl flex flex-col">
      <Icon size={22} className={TONES[tone].icon} />
      <span className="mt-4 text-xl md:text-2xl font-bold text-white tabular-nums">{value}</span>
      <span className="font-medium text-gray-200">{TOPICS[topic].title}</span>
      <span className="mt-1 text-xs text-gray-400">{note}</span>
    </button>
  </div>
);

const ItemRow: React.FC<{ item: Item; note?: React.ReactNode }> = ({ item, note }) => (
  <Link
    to={`/items/${item.id}`}
    className="flex items-center gap-3 p-4 hover:bg-gray-800 transition-colors"
  >
    <ItemTypeIcon type={item.type} />
    <span className="flex-1 min-w-0">
      <span className="block font-medium text-white break-words">{item.name}</span>
      <span className="block text-xs text-gray-400 break-words">{note ?? item.data?.username}</span>
    </span>
    <ChevronRight size={18} className="text-gray-400 shrink-0" />
  </Link>
);

const Rows: React.FC<{ children: React.ReactNode; empty: string }> = ({ children, empty }) =>
  React.Children.count(children) === 0 ? (
    <p className="flex items-center gap-2 py-6 text-gray-300">
      <Check size={20} className="text-green-400 shrink-0" /> {empty}
    </p>
  ) : (
    <div className="border border-gray-800 rounded-xl divide-y divide-gray-800 overflow-hidden">{children}</div>
  );

// --- Page ---

interface Device { id: string; device_id: string; device_name?: string; last_active?: string }
interface StoredFile { id: string; name: string; size: number; itemId: string; createdAt: string }

const Guardian: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const masterKey = useAuthStore((state) => state.masterKey);
  const deviceId = useAuthStore((state) => state.deviceId);
  const { items: allItems, loadItems } = useItemStore();
  const [ready, setReady] = useState(false);
  const {
    isScanning, scanProgress, lastScan, findings, breachCheck, error: scanError,
    startScan, startBreachCheck, fetchLatestScan, fetchFindings,
  } = useGuardianStore();
  const { backupHealth, loadBackupHealth } = useBackupStore();

  // In the address, so that the Back button of the phone works
  const [params, setParams] = useSearchParams();
  const view = params.get("view") as Topic | "generator" | null;
  const open = (next: Topic | "generator") => setParams({ view: next });

  const [dialog, setDialog] = useState<"scan" | "history" | "findings" | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [files, setFiles] = useState<StoredFile[]>([]);

  const items = useMemo(() => allItems.filter((item) => !item.deletedAt), [allItems]);
  const stats = useMemo(() => analyse(items), [items]);
  const leaked = useMemo(
    () =>
      findings
        .filter((finding) => finding.findingType === "compromised" && !finding.resolved)
        .flatMap((finding) => {
          const item = items.find(({ id }) => id === finding.itemId);
          return item ? [{ item, times: finding.details?.breach_count as number | undefined }] : [];
        }),
    [findings, items]
  );

  useEffect(() => {
    if (!user || !masterKey) return;
    void loadItems().finally(() => setReady(true));
    void fetchLatestScan(user.id);
    void fetchFindings(user.id);
    void loadBackupHealth();
    DatabaseService.getDevices(user.id).then(setDevices, (error) => console.error("Devices:", error));

    const loadFiles = async () => {
      // The server returns only the files of this account
      const { data, error } = await supabase
        .from("file_attachments")
        .select("id, item_id, name_encrypted, size_bytes, created_at");
      if (error) throw error;
      setFiles(
        await Promise.all(
          (data ?? []).map(async (file) => ({
            id: file.id,
            name: await EncryptionService.decrypt(file.name_encrypted, masterKey).catch(() => "Unknown file"),
            size: file.size_bytes ?? 0,
            itemId: file.item_id,
            createdAt: file.created_at,
          }))
        )
      );
    };
    loadFiles().catch((error) => console.error("Files:", error));
  }, [user?.id]);

  const scan = async (types: ScanType[]) => {
    setDialog(null);
    if (!user) return;
    if (types.includes("passwords")) await startScan(user.id, items);
    if (types.includes("breaches")) await startBreachCheck(user.id, items);
    if (!useGuardianStore.getState().error) toast("Scan finished");
  };

  const signOutOthers = async () => {
    const sure = await ask({
      title: "Sign out all other devices?",
      message: "They then need your password and your passphrase again. It can take up to an hour until every device notices.",
      confirmText: "Sign out others",
      type: "warning",
    });
    if (!sure || !user) return;
    try {
      const { error } = await supabase.auth.signOut({ scope: "others" });
      if (error) throw error;
      const others = devices.filter((device) => device.device_id !== deviceId);
      if (others.length > 0) {
        const removed = await supabase.from("devices").delete().in("id", others.map(({ id }) => id));
        if (removed.error) throw removed.error;
      }
      setDevices(devices.filter((device) => device.device_id === deviceId));
      toast("The other devices are signed out");
    } catch (error) {
      console.error("Sign out others:", error);
      toastError("That did not work. Check your connection and try again.");
    }
  };

  const lastBackup =
    !backupHealth ? "…"
    : backupHealth.daysSinceLastBackup === null ? "None"
    : backupHealth.daysSinceLastBackup === 0 ? "Today"
    : `${count(backupHealth.daysSinceLastBackup, "day")} old`;
  const breachText =
    leaked.length > 0 ? "Change them today"
    : !breachCheck ? "Not checked yet"
    : breachCheck.unchecked > 0 ? "Some were not checked"
    : "None found";
  const scoreText =
    stats.score === null ? "Add a password to get a score"
    : stats.score >= 80 ? "Strong"
    : stats.score >= 50 ? "Can be better"
    : "Needs work";

  const dialogs = (
    <>
      {isScanning && <ScanProgress percent={scanProgress} />}
      {dialog === "scan" && <ScanDialog onClose={() => setDialog(null)} onScan={scan} />}
      {dialog === "history" && user && (
        <React.Suspense fallback={null}>
          <ScanHistory userId={user.id} onClose={() => setDialog(null)} />
        </React.Suspense>
      )}
      {dialog === "findings" && user && (
        <FindingsManager userId={user.id} onClose={() => setDialog(null)} />
      )}
    </>
  );

  // --- One topic ---

  if (view && view !== "generator" && view in TOPICS) {
    const contents: Record<Topic, () => React.ReactNode> = {
      score: () => (
        <dl className="border border-gray-800 rounded-xl divide-y divide-gray-800">
          {[["Strong", stats.strengths.strong], ["Medium", stats.strengths.medium], ["Weak", stats.strengths.weak], ["All passwords", stats.passwords]].map(
            ([name, number]) => (
              <div key={name} className="flex justify-between p-4">
                <dt className="text-gray-300">{name}</dt>
                <dd className="font-bold text-white tabular-nums">{number}</dd>
              </div>
            )
          )}
        </dl>
      ),
      weak: () => (
        <Rows empty="No weak passwords.">
          {stats.weak.map(({ item, issues }) => (
            <ItemRow key={item.id} item={item} note={issues[0] ?? "Too short or too simple"} />
          ))}
        </Rows>
      ),
      reused: () =>
        stats.reused.length === 0 ? <Rows empty="Every password is used once.">{[]}</Rows> : (
          <div className="space-y-6">
            {stats.reused.map((group) => (
              <section key={group[0].id}>
                <h3 className="mb-2 font-medium text-gray-300">{count(group.length, "item")} with the same password</h3>
                <Rows empty="">{group.map((item) => <ItemRow key={item.id} item={item} />)}</Rows>
              </section>
            ))}
          </div>
        ),
      leaked: () =>
        !breachCheck ? (
          <div className="space-y-4">
            <p className="text-gray-300">Your passwords were not checked yet.</p>
            <Button onClick={() => scan(["breaches"])}>Check now</Button>
          </div>
        ) : (
          <Rows empty={breachCheck.unchecked > 0 ? "None found so far. Some passwords were not checked." : "None of your passwords was found in a leak."}>
            {leaked.map(({ item, times }) => (
              <ItemRow key={item.id} item={item} note={times ? `Seen ${times.toLocaleString()} times in leaks` : "Seen in a leak"} />
            ))}
          </Rows>
        ),
      old: () => (
        <Rows empty="All passwords are newer than a year.">
          {stats.old.map((item) => (
            <ItemRow key={item.id} item={item} note={`Set ${new Date(passwordDate(item)).toLocaleDateString()}`} />
          ))}
        </Rows>
      ),
      expiry: () => (
        <Rows empty="Nothing ends in the next 90 days.">
          {stats.expiring.map(({ item, what, days }) => (
            <ItemRow key={item.id} item={item} note={`${what}: ${daysText(days)}`} />
          ))}
        </Rows>
      ),
      files: () => (
        <Rows empty="No files yet.">
          {files.map((file) => {
            const item = items.find(({ id }) => id === file.itemId);
            return (
              <Link key={file.id} to={`/items/${file.itemId}`} className="flex items-center gap-3 p-4 hover:bg-gray-800">
                <FileText size={20} className="text-blue-400 shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium text-white break-words">{file.name}</span>
                  <span className="block text-xs text-gray-400">
                    {fileSize(file.size)}{item && `, in ${item.name}`}, added {new Date(file.createdAt).toLocaleDateString()}
                  </span>
                </span>
                <ChevronRight size={18} className="text-gray-400 shrink-0" />
              </Link>
            );
          })}
        </Rows>
      ),
      devices: () => (
        <div className="space-y-4">
          <Rows empty="No devices yet.">
            {devices.map((device) => (
              <div key={device.id} className="flex items-center gap-3 p-4">
                <Smartphone size={20} className="text-gray-300 shrink-0" />
                <span className="min-w-0">
                  <span className="block font-medium text-white break-words">{device.device_name || "Unknown device"}</span>
                  <span className="block text-xs text-gray-400">
                    {device.device_id === deviceId ? "This device" : `Last used: ${formatRelativeDate(device.last_active)}`}
                  </span>
                </span>
              </div>
            ))}
          </Rows>
          <Button onClick={signOutOthers}>Sign out all other devices</Button>
        </div>
      ),
      backup: () => (
        <div className="space-y-4">
          <p className="text-gray-300">{backupHealth?.recommendation ?? "Loading…"}</p>
          {!!backupHealth?.totalBackups && (
            <p className="text-gray-300">
              {count(backupHealth.totalBackups, "backup")} so far. The last one has {count(backupHealth.lastBackupItemCount, "item")}.
            </p>
          )}
          <Button onClick={() => navigate("/settings/backup")}>Open backups</Button>
        </div>
      ),
    };

    return (
      <div className="max-w-3xl mx-auto pb-4">
        {dialogs}
        <BackLink onClick={() => navigate(-1)}>Guardian</BackLink>
        <h1 className="mt-2 text-xl md:text-2xl font-bold text-white">{TOPICS[view].title}</h1>
        <p className="mt-1 mb-6 text-gray-400">{TOPICS[view].about}</p>
        {contents[view]()}
        <h2 className="mt-8 mb-2 font-bold text-white">Good to know</h2>
        <ul className="list-disc pl-5 space-y-1 text-gray-300">
          {TOPICS[view].tips.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      </div>
    );
  }

  // --- Overview ---

  const card = (topic: Topic) => ({ topic, onOpen: () => open(topic) });

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-4">
      {dialogs}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-white">Guardian</h1>
          <p className="mt-1 text-xs text-gray-400">
            {lastScan ? `Last scan: ${formatRelativeDate(lastScan.scanDate)}` : "No scan yet"}
          </p>
        </div>
        <Button variant="primary"
          onClick={() => setDialog("scan")}>
          <Scan size={18} /> Scan
        </Button>
      </div>

      {(scanError || (breachCheck && breachCheck.unchecked > 0)) && !isScanning && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-amber-950/40 border border-amber-500/50 text-amber-200">
          <span>{scanError || "Some passwords could not be checked for leaks. They may not be safe."}</span>
          <Button onClick={() => scan(["breaches"])}>Check again</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Tabs label="Guardian" value={view === "generator" ? "generator" : "overview"}
          onChange={(next) => (next === "generator" ? open("generator") : setParams({}))}
          tabs={[{ value: "overview", label: "Overview" }, { value: "generator", label: "Generator" }]} />
        {lastScan && !view && (
          <>
            <Button variant="ghost" onClick={() => setDialog("history")}>Scan history</Button>
            {findings.length > 0 && (
              <Button variant="ghost" onClick={() => setDialog("findings")}>Findings ({findings.length})</Button>
            )}
          </>
        )}
      </div>

      {view === "generator" ? (
        <PasswordGenerator />
      ) : !ready && items.length === 0 ? (
        <Skeleton rows={4} />
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
          <Card {...card("score")} icon={ShieldCheck} note={scoreText}
            value={stats.score === null ? "–" : <>{stats.score}<span className="text-base font-medium text-gray-400"> / 100</span></>}
            tone={stats.score === null ? "plain" : stats.score >= 80 ? "good" : "warn"} />
          <Card {...card("weak")} icon={ShieldAlert} value={stats.weak.length}
            note={stats.weak.length ? "Open to fix them" : "None"} tone={stats.weak.length ? "bad" : "good"} />
          <Card {...card("reused")} icon={Copy} value={stats.reused.length}
            note={stats.reused.length ? `On ${count(stats.reused.flat().length, "item")}` : "None"} tone={stats.reused.length ? "bad" : "good"} />
          <Card {...card("leaked")} icon={AlertTriangle} value={breachCheck ? leaked.length : "–"}
            note={breachText} tone={leaked.length ? "bad" : breachCheck?.unchecked === 0 ? "good" : "plain"} />

          <section className={`col-span-2 p-4 md:p-5 ${cardClass}`}>
            <h2 className="flex justify-between mb-4 font-medium text-gray-200">
              In your vault <span className="text-gray-400">{count(items.length, "item")}</span>
            </h2>
            {items.length === 0 ? (
              <p className="text-xs text-gray-400">Add your first item to see it here.</p>
            ) : (
              <>
                <div className="flex gap-0.5 h-3 rounded-full overflow-hidden" aria-hidden="true">
                  {stats.types.map(([type, number]) => (
                    <div key={type} className={typeBar(type)} style={{ flexGrow: number }} />
                  ))}
                </div>
                <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-gray-300">
                  {stats.types.map(([type, number]) => (
                    <li key={type} className="flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-sm ${typeBar(type)}`} aria-hidden="true" />
                      {typeLabel(type)} <span className="text-gray-400 tabular-nums">{number}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className={`col-span-2 relative ${cardClass}`}>
            <button onClick={() => open("expiry")} className="w-full h-full p-4 md:p-5 text-left rounded-2xl hover:bg-gray-850 transition-colors flex flex-col">
              <span className="flex items-center gap-2 font-medium text-gray-200">
                <Calendar size={18} className="text-gray-300" /> {TOPICS.expiry.title}
              </span>
              {stats.expiring.length === 0 ? (
                <span className="mt-4 text-xs text-gray-400">Nothing ends in the next 90 days</span>
              ) : (
                <span className="mt-3 w-full space-y-1.5">
                  {stats.expiring.slice(0, 3).map(({ item, days }) => (
                    <span key={item.id} className="flex justify-between gap-4">
                      <span className="text-white truncate">{item.name}</span>
                      <span className={`shrink-0 ${days < 0 ? "text-red-400" : "text-amber-400"}`}>{daysText(days)}</span>
                    </span>
                  ))}
                  {stats.expiring.length > 3 && (
                    <span className="block text-xs text-gray-400">and {stats.expiring.length - 3} more</span>
                  )}
                </span>
              )}
            </button>
          </section>

          <Card {...card("backup")} icon={HardDrive} value={lastBackup}
            note={backupHealth?.status === "healthy" ? "Up to date" : backupHealth ? "Make a new backup" : "Loading"}
            tone={!backupHealth ? "plain" : backupHealth.status === "healthy" ? "good" : backupHealth.status === "warning" ? "warn" : "bad"} />
          <Card {...card("devices")} icon={Smartphone} value={devices.length} note="Opened your vault" tone="plain" />
          <Card {...card("files")} icon={FileText} value={files.length}
            note={files.length ? fileSize(files.reduce((sum, file) => sum + file.size, 0)) : "No files"} tone="plain" />
          <Card {...card("old")} icon={History} value={stats.old.length} note={stats.old.length ? "Only worth a look" : "None"} tone="plain" />
        </div>
      )}
    </div>
  );
};

export default Guardian;
