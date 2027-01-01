import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HardDrive, Plus, ShieldCheck } from "lucide-react";
import { useData } from "../../App";
import { useAuthStore } from "../stores/auth";
import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";
import { copySecret } from "../stores/clipboard";
import { analyzePassword } from "../services/passwordAnalyzer";
import { generateTOTP } from "../services/passwordGenerator";
import { ItemType, type Item } from "../../types";
import { ItemTypeIcon, typeColor } from "../components/itemTypes";
import { SiteIcon } from "../components/SiteIcon";
import { vaultColor } from "../components/vaultLook";
import { BiometricOffer } from "../components/BiometricOffer";
import { Button } from "../components/ui/Button";
import { CodeCard } from "../components/ui/CodeCard";
import { CopyButton } from "../components/ui/CopyButton";
import { QuickRow } from "../components/ui/QuickRow";
import { SeaStatus } from "../components/ui/SeaStatus";
import { SectionHead } from "../components/ui/SectionHead";
import { Skeleton } from "../components/ui/Skeleton";
import { Tile } from "../components/ui/Tile";
import { VaultCard } from "../components/ui/VaultCard";
import { cardClass } from "../components/ui/styles";

const DAY = 86_400_000;

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const itemTile = (item: Item) => {
  const site = item.type === ItemType.LOGIN ? item.data?.url : item.type === ItemType.BANK ? item.data?.website : undefined;
  return (
    <Tile
      color={typeColor(item.type)}
      icon={<SiteIcon url={site} fallback={<ItemTypeIcon type={item.type} size={18} />} />}
    />
  );
};

const itemDetail = (item: Item): string => {
  if (item.type === ItemType.CARD && item.data?.number) {
    const clean = String(item.data.number).replace(/\s/g, "");
    return clean.length >= 4 ? `Card •••• ${clean.slice(-4)}` : "Card";
  }
  return item.data?.username || item.data?.email || item.data?.url || "Saved item";
};

const nextExpiring = (items: Item[]): { item: Item; days: number } | null => {
  const now = Date.now();
  let best: { item: Item; days: number } | null = null;
  for (const item of items) {
    let date: number | null = null;
    if (item.type === ItemType.CARD && item.data?.expiry) {
      const [m, y] = item.data.expiry.split("/").map(Number);
      if (m && y) date = new Date(2000 + (y % 100), m, 1).getTime() - DAY;
    } else if (item.type === ItemType.ID_CARD && item.data?.validTill) {
      const parsed = Date.parse(item.data.validTill);
      if (!isNaN(parsed)) date = parsed;
    }
    if (date !== null) {
      const days = Math.ceil((date - now) / DAY);
      if (days < 90 && (!best || days < best.days)) best = { item, days };
    }
  }
  return best;
};

const Home: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { items: allItems, isLoading } = useItemStore();
  const { vaults: allVaults } = useVaultStore();
  const { settings } = useData();

  const [codes, setCodes] = useState<Record<string, string>>({});
  const [left, setLeft] = useState(() => (30 - (Math.floor(Date.now() / 1000) % 30)) / 30);
  const [noBackup, setNoBackup] = useState(false);

  const items = useMemo(
    () => allItems.filter((item) => !item.deletedAt && !item.archivedAt),
    [allItems]
  );
  const vaults = useMemo(
    () => allVaults.filter((vault) => !vault.deletedAt),
    [allVaults]
  );

  // Up to 4 items with TOTP keys, favourites first
  const totpItems = useMemo(
    () =>
      items
        .filter((item) => !!item.data?.totp)
        .sort((a, b) => Number(!!b.isFavorite) - Number(!!a.isFavorite))
        .slice(0, 4),
    [items]
  );

  // Up to 5 items for Quick copy, favourites first
  const quickItems = useMemo(
    () =>
      [...items]
        .filter((item) => item.data?.password || item.data?.username || item.data?.email || item.data?.number)
        .sort((a, b) => Number(!!b.isFavorite) - Number(!!a.isFavorite))
        .slice(0, 5),
    [items]
  );

  // Password health summary for SeaStatus and Needs you
  const { fixCount, firstFixName } = useMemo(() => {
    const withPass = items.filter((item) => item.data?.password);
    const counts = new Map<string, number>();
    for (const item of withPass) {
      counts.set(item.data.password!, (counts.get(item.data.password!) ?? 0) + 1);
    }
    const toFix = withPass.filter((item) => {
      const { strength } = analyzePassword(item.data.password!);
      return strength === "weak" || (counts.get(item.data.password!) ?? 0) > 1;
    });
    return { fixCount: toFix.length, firstFixName: toFix[0]?.name };
  }, [items]);

  const expiring = useMemo(() => nextExpiring(items), [items]);

  // Live TOTP generation + 30s countdown ring
  useEffect(() => {
    if (totpItems.length === 0) return;
    let active = true;
    let lastWindow = -1;

    const tick = async () => {
      const sec = Math.floor(Date.now() / 1000);
      const win = Math.floor(sec / 30);
      if (active) setLeft((30 - (sec % 30)) / 30);
      if (win !== lastWindow) {
        lastWindow = win;
        const entries = await Promise.all(
          totpItems.map(async (item) => {
            try {
              const code = await generateTOTP(item.data.totp!);
              return [item.id, code] as const;
            } catch {
              return [item.id, ""] as const;
            }
          })
        );
        if (active) setCodes(Object.fromEntries(entries.filter(([, c]) => c)));
      }
    };

    void tick();
    const id = window.setInterval(() => void tick(), 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [totpItems]);

  // Check backup health once
  useEffect(() => {
    let active = true;
    import("../services/backupService")
      .then(({ default: BackupService }) => BackupService.getBackupHealth())
      .then((health) => {
        if (active) setNoBackup(health.totalBackups === 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const title = user?.name ? `${greeting()}, ${user.name}` : greeting();

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-4">
      {/* Hero over the painting */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2.5">
          <h1 className="text-hero text-ink">{title}</h1>
          <SeaStatus
            fixes={fixCount}
            note={fixCount > 0 ? `${count(fixCount, "password")} to fix` : "Every password is good"}
          />
        </div>
        <Button variant="primary" onClick={() => navigate("/items/new")}>
          <Plus size={18} /> New item
        </Button>
      </div>

      <BiometricOffer />

      {totpItems.length > 0 && (
        <section>
          <SectionHead title="Codes you use most" action="All codes" onAction={() => navigate("/items")} />
          <div className="hk-codes">
            {totpItems.map((item) => (
              <CodeCard
                key={item.id}
                name={item.name}
                code={codes[item.id] ?? "000000"}
                tile={itemTile(item)}
                left={left}
                onCopy={(code) => copySecret(`${item.id}-totp`, code, settings.clipboardClearSeconds)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Work surface below the painting */}
      <div className="bg-panel rounded-t-pane -mx-[clamp(18px,2.8vw,36px)] px-[clamp(18px,2.8vw,36px)] pt-6 pb-8">
        {isLoading && items.length === 0 ? (
          <Skeleton rows={4} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
            <section>
              <SectionHead title="Quick copy" action="All items" onAction={() => navigate("/items")} />
              {quickItems.length === 0 ? (
                <div className={`${cardClass} p-6 text-body text-dim`}>
                  No saved passwords or cards yet. Add your first item to copy from here.
                </div>
              ) : (
                <div className={`${cardClass} overflow-hidden`}>
                  {quickItems.map((item) => (
                    <QuickRow
                      key={item.id}
                      tile={itemTile(item)}
                      name={item.name}
                      detail={itemDetail(item)}
                      onOpen={() => navigate(`/items/${item.id}`)}
                    >
                      {item.type === ItemType.CARD ? (
                        <CopyButton
                          id={`${item.id}-number`}
                          name={`number of ${item.name}`}
                          value={item.data?.number}
                        />
                      ) : (
                        <>
                          <CopyButton
                            id={`${item.id}-user`}
                            name={`username of ${item.name}`}
                            value={item.data?.username || item.data?.email}
                            className="hidden sm:inline-flex"
                          />
                          <CopyButton
                            id={`${item.id}-pass`}
                            name={`password of ${item.name}`}
                            value={item.data?.password}
                          />
                        </>
                      )}
                    </QuickRow>
                  ))}
                </div>
              )}
            </section>

            <div className="space-y-6">
              <section>
                <SectionHead title="Needs you" />
                <div className={`${cardClass} overflow-hidden`}>
                  {fixCount > 0 && (
                    <QuickRow
                      number={fixCount}
                      name="Passwords to fix"
                      detail={firstFixName ? `Start with ${firstFixName}` : "Weak or reused passwords"}
                      fix
                      onOpen={() => navigate("/guardian")}
                    >
                      <Button onClick={() => navigate("/guardian")}>Fix</Button>
                    </QuickRow>
                  )}
                  {expiring && (
                    <QuickRow
                      number={Math.max(0, expiring.days)}
                      name={expiring.item.name}
                      detail={expiring.days <= 0 ? "Ended already" : "Days until it ends"}
                      fix={expiring.days <= 30}
                      onOpen={() => navigate(`/items/${expiring.item.id}`)}
                    >
                      <Button onClick={() => navigate(`/items/${expiring.item.id}`)}>Open</Button>
                    </QuickRow>
                  )}
                  {noBackup && (
                    <QuickRow
                      tile={
                        <span className="hk-ibox text-fix bg-fixbg">
                          <HardDrive size={17} />
                        </span>
                      }
                      name="No backup yet"
                      detail="Keep a copy of your vault"
                      fix
                      onOpen={() => navigate("/settings/backup")}
                    >
                      <Button onClick={() => navigate("/settings/backup")}>Back up</Button>
                    </QuickRow>
                  )}
                  {fixCount === 0 && !expiring && !noBackup && (
                    <QuickRow
                      tile={
                        <span className="hk-ibox text-ok bg-okbg">
                          <ShieldCheck size={17} />
                        </span>
                      }
                      name="All clear"
                      detail="Nothing needs your attention right now"
                      onOpen={() => navigate("/guardian")}
                    />
                  )}
                </div>
              </section>

              {vaults.length > 0 && (
                <section>
                  <SectionHead title="Vaults" action="All vaults" onAction={() => navigate("/vaults")} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {vaults.slice(0, 3).map((vault) => (
                      <VaultCard
                        key={vault.id}
                        name={vault.name}
                        detail={count(vault.itemCount, "item")}
                        color={vaultColor(vault.id)}
                        onOpen={() => navigate(`/items?vault=${vault.id}`)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Home;
