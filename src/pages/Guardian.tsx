import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Check, ChevronRight, FileText, Scan, Smartphone } from "lucide-react";
import { supabase } from "../supabaseClient";
import DatabaseService, { type DeviceRow } from "../services/database";
import EncryptionService from "../services/encryption";
import { analyzePassword } from "../services/passwordAnalyzer";
import { useAuthStore } from "../stores/auth";
import { useBackupStore } from "../stores/backupStore";
import { ask, toast, toastError } from "../stores/feedback";
import { useGuardianStore } from "../stores/guardianStore";
import { useItemStore } from "../stores/itemStore";
import { formatRelativeDate } from "../utils/dateUtils";
import { ItemTypeIcon, typeBar, typeColor, typeLabel } from "../components/itemTypes";
import { FindingsManager } from "../components/FindingsManager";
import { SiteIcon } from "../components/SiteIcon";
import { PasswordGenerator } from "../components/guardian/PasswordGenerator";
import { ScanDialog, ScanProgress, ScanType } from "../components/guardian/ScanDialogs";
import { Topic, TOPICS } from "../components/guardian/topics";
import { ItemType, type Item } from "../../types";
import { Button } from "../components/ui/Button";
import { Notice } from "../components/ui/Notice";
import { BackLink } from "../components/ui/PageHeader";
import { QuickRow } from "../components/ui/QuickRow";
import { ScoreCard } from "../components/ui/ScoreCard";
import { SeaStatus } from "../components/ui/SeaStatus";
import { Skeleton } from "../components/ui/Skeleton";
import { StatCard } from "../components/ui/StatCard";
import { Tabs } from "../components/ui/Tabs";
import { Tile } from "../components/ui/Tile";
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

const itemTile = (item: Item) => {
  const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
  return (
    <Tile
      color={typeColor(item.type)}
      icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={18} />} />}
    />
  );
};

// --- Parts ---

const ItemRow: React.FC<{ item: Item; note?: React.ReactNode }> = ({ item, note }) => (
  <Link to={`/items/${item.id}`} className="hk-line">
    {itemTile(item)}
    <span className="flex-1 min-w-0">
      <span className="block text-body-strong text-ink break-words">{item.name}</span>
      <span className="block text-label text-dim break-words">{note ?? item.data?.username}</span>
    </span>
    <ChevronRight size={18} className="text-dim shrink-0" />
  </Link>
);

const Rows: React.FC<{ children: React.ReactNode; empty: string }> = ({ children, empty }) =>
  React.Children.count(children) === 0 ? (
    <p className="flex items-center gap-2 py-6 text-body text-dim">
      <Check size={20} className="text-ok shrink-0" /> {empty}
    </p>
  ) : (
    <div className={`${cardClass} overflow-hidden`}>{children}</div>
  );

// --- Page ---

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
  const [devices, setDevices] = useState<DeviceRow[]>([]);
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

  // Deduplicated list of items that need a password change
  const toFix = useMemo(() => {
    const map = new Map<string, { item: Item; reason: string }>();
    for (const { item } of leaked) {
      map.set(item.id, { item, reason: "In a known leak" });
    }
    for (const group of stats.reused) {
      for (const item of group) {
        if (!map.has(item.id)) map.set(item.id, { item, reason: "Used on more than one site" });
      }
    }
    for (const { item } of stats.weak) {
      if (!map.has(item.id)) map.set(item.id, { item, reason: "Easy to guess" });
    }
    return [...map.values()];
  }, [leaked, stats.reused, stats.weak]);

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
        <dl className={`${cardClass} divide-y divide-divider overflow-hidden`}>
          {[
            ["Strong", stats.strengths.strong],
            ["Fair", stats.strengths.medium],
            ["Weak", stats.strengths.weak],
            ["All passwords", stats.passwords],
          ].map(([name, number]) => (
            <div key={name} className="flex justify-between px-4 py-3.5">
              <dt className="text-body text-dim">{name}</dt>
              <dd className="text-body-strong text-ink tabular-nums">{number}</dd>
            </div>
          ))}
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
        stats.reused.length === 0 ? (
          <Rows empty="Every password is used once.">{[]}</Rows>
        ) : (
          <div className="space-y-6">
            {stats.reused.map((group) => (
              <section key={group[0].id}>
                <h3 className="mb-2 text-label text-dim">{count(group.length, "item")} with the same password</h3>
                <Rows empty="">{group.map((item) => <ItemRow key={item.id} item={item} />)}</Rows>
              </section>
            ))}
          </div>
        ),
      leaked: () =>
        !breachCheck ? (
          <div className="space-y-4">
            <p className="text-body text-dim">Your passwords were not checked yet.</p>
            <Button onClick={() => scan(["breaches"])}>Check now</Button>
          </div>
        ) : (
          <Rows
            empty={
              breachCheck.unchecked > 0
                ? "None found so far. Some passwords were not checked."
                : "None of your passwords was found in a leak."
            }
          >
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
              <Link key={file.id} to={`/items/${file.itemId}`} className="hk-line">
                <span className="hk-ibox"><FileText size={17} /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-body-strong text-ink break-words">{file.name}</span>
                  <span className="block text-label text-dim">
                    {fileSize(file.size)}{item && `, in ${item.name}`}, added {new Date(file.createdAt).toLocaleDateString()}
                  </span>
                </span>
                <ChevronRight size={18} className="text-dim shrink-0" />
              </Link>
            );
          })}
        </Rows>
      ),
      devices: () => (
        <div className="space-y-4">
          <Rows empty="No devices yet.">
            {devices.map((device) => (
              <div key={device.id} className="hk-line">
                <span className="hk-ibox"><Smartphone size={17} /></span>
                <span className="min-w-0">
                  <span className="block text-body-strong text-ink break-words">{device.device_name || "Unknown device"}</span>
                  <span className="block text-label text-dim">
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
          <p className="text-body text-dim">{backupHealth?.recommendation ?? "Loading…"}</p>
          {!!backupHealth?.totalBackups && (
            <p className="text-body text-dim">
              {count(backupHealth.totalBackups, "backup")} so far. The last one has {count(backupHealth.lastBackupItemCount, "item")}.
            </p>
          )}
          <Button onClick={() => navigate("/settings/backup")}>Open backups</Button>
        </div>
      ),
    };

    return (
      <div className="max-w-[var(--size-page)] mx-auto pb-4">
        {dialogs}
        <BackLink onClick={() => navigate(-1)}>Guardian</BackLink>
        <h1 className="mt-2 text-title text-ink">{TOPICS[view].title}</h1>
        <p className="mt-1 mb-6 text-body text-dim">{TOPICS[view].about}</p>
        {contents[view]()}
        <h2 className="mt-8 mb-2 text-body-strong text-ink">Good to know</h2>
        <ul className="list-disc pl-5 space-y-1 text-body text-dim">
          {TOPICS[view].tips.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      </div>
    );
  }

  // --- Overview ---

  const scoreTitle =
    stats.score === null
      ? "Add a password to get a score"
      : toFix.length > 0
        ? `${count(toFix.length, "password")} need${toFix.length === 1 ? "s" : ""} a change`
        : "Your passwords look strong";

  const reusedCount = stats.reused.reduce((sum, group) => sum + group.length, 0);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-4">
      {dialogs}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2.5">
          <h1 className="text-title text-ink">Guardian</h1>
          <SeaStatus
            fixes={toFix.length}
            note={
              toFix.length > 0
                ? `${count(toFix.length, "password")} to fix${lastScan ? ` · Scanned ${formatRelativeDate(lastScan.scanDate)}` : ""}`
                : lastScan
                  ? `Scanned ${formatRelativeDate(lastScan.scanDate)}`
                  : "Not scanned yet"
            }
          />
        </div>
        <Button variant="primary" onClick={() => setDialog("scan")}>
          <Scan size={18} /> Scan
        </Button>
      </div>

      {(scanError || (breachCheck && breachCheck.unchecked > 0)) && !isScanning && (
        <Notice action="Check again" onAction={() => scan(["breaches"])}>
          {scanError || "Some passwords could not be checked for leaks. They may not be safe."}
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          label="Guardian"
          value={view === "generator" ? "generator" : "overview"}
          onChange={(next) => (next === "generator" ? open("generator") : setParams({}))}
          tabs={[
            { value: "overview", label: "Overview" },
            { value: "generator", label: "Generator" },
          ]}
        />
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
        <div className="space-y-6">
          <ScoreCard
            score={stats.score}
            title={scoreTitle}
            counts={[
              ["Leaked", breachCheck ? leaked.length : "–", true],
              ["Reused", reusedCount, true],
              ["Weak", stats.weak.length, true],
              ["Good", stats.strengths.strong + stats.strengths.medium, false],
            ]}
          />

          <div className="bg-panel rounded-t-pane -mx-[clamp(18px,2.8vw,36px)] px-[clamp(18px,2.8vw,36px)] pt-6 pb-8 space-y-6">
          {toFix.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-body-strong text-ink">Passwords to fix</h2>
                <button
                  type="button"
                  onClick={() => open("generator")}
                  className="text-label text-dim hover:text-ink transition-colors"
                >
                  Make a password
                </button>
              </div>
              <div className={`${cardClass} overflow-hidden`}>
                {toFix.map(({ item, reason }, index) => (
                  <QuickRow
                    key={item.id}
                    tile={itemTile(item)}
                    name={item.name}
                    detail={reason}
                    fix
                    onOpen={() => navigate(`/items/${item.id}`)}
                  >
                    <Button
                      variant={index === 0 ? "primary" : "secondary"}
                      onClick={() => navigate(`/items/${item.id}`, { state: { isEditing: true } })}
                    >
                      New password
                    </Button>
                  </QuickRow>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            <StatCard
              value={stats.weak.length}
              label="Weak"
              note={stats.weak.length ? "Open to fix them" : "None"}
              hot={stats.weak.length > 0}
              onClick={() => open("weak")}
            />
            <StatCard
              value={stats.reused.length}
              label="Reused"
              note={stats.reused.length ? `On ${count(reusedCount, "item")}` : "None"}
              hot={stats.reused.length > 0}
              onClick={() => open("reused")}
            />
            <StatCard
              value={breachCheck ? leaked.length : "–"}
              label="Leaked"
              note={breachText}
              hot={leaked.length > 0}
              onClick={() => open("leaked")}
            />
            <StatCard
              value={lastBackup}
              label="Backups"
              note={backupHealth?.status === "healthy" ? "Up to date" : backupHealth ? "Make a new backup" : "Loading"}
              hot={!!backupHealth && backupHealth.status !== "healthy"}
              onClick={() => open("backup")}
            />
            <StatCard value={devices.length} label="Devices" note="Opened your vault" onClick={() => open("devices")} />
            <StatCard
              value={files.length}
              label="Files"
              note={files.length ? fileSize(files.reduce((sum, file) => sum + file.size, 0)) : "No files"}
              onClick={() => open("files")}
            />
            <StatCard
              value={stats.old.length}
              label="Old passwords"
              note={stats.old.length ? "Older than a year" : "None"}
              onClick={() => open("old")}
            />
            <StatCard
              value={stats.expiring.length}
              label={TOPICS.expiry.title}
              note={stats.expiring.length ? daysText(stats.expiring[0].days) : "Nothing in 90 days"}
              hot={stats.expiring.some(({ days }) => days < 0)}
              onClick={() => open("expiry")}
            />
          </div>

          <section className={`${cardClass} p-5`}>
            <h2 className="flex justify-between mb-4 text-body-strong text-ink">
              In your vault <span className="font-normal text-dim tabular-nums">{count(items.length, "item")}</span>
            </h2>
            {items.length === 0 ? (
              <p className="text-body text-dim">Add your first item to see it here.</p>
            ) : (
              <>
                <div className="flex gap-0.5 h-3 rounded-full overflow-hidden" aria-hidden="true">
                  {stats.types.map(([type, number]) => (
                    <div key={type} className={typeBar(type)} style={{ flexGrow: number }} />
                  ))}
                </div>
                <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-body text-dim">
                  {stats.types.map(([type, number]) => (
                    <li key={type} className="flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-sm ${typeBar(type)}`} aria-hidden="true" />
                      {typeLabel(type)} <span className="text-ink tabular-nums">{number}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          </div>
        </div>
      )}
    </div>
  );
};

export default Guardian;
