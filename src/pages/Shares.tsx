import React, { useEffect, useState } from "react";
import { Ban, Check, Copy, Link2 } from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { ask, toast, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import { useShareStore } from "../stores/shareStore";
import { useVaultStore } from "../stores/vaultStore";
import { formatDate } from "../utils/dateUtils";
import { shareStatus, ShareStatus } from "../utils/shareStatus";
import type { Share } from "../../types";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/IconButton";
import { BackLink } from "../components/ui/PageHeader";
import { QuickRow } from "../components/ui/QuickRow";
import { Skeleton } from "../components/ui/Skeleton";
import { Tabs } from "../components/ui/Tabs";
import { Tag } from "../components/ui/Tag";
import { cardClass } from "../components/ui/styles";

const STATUS: Record<ShareStatus, { text: string; tone: "ok" | "quiet" | "fix" }> = {
  active: { text: "Open", tone: "ok" },
  expired: { text: "Ended", tone: "quiet" },
  used: { text: "Used up", tone: "quiet" },
  revoked: { text: "Stopped", tone: "fix" },
};

const Shares: React.FC = () => {
  const { shares, fetchShares, revokeShare, getShareUrl, isLoading } = useShareStore();
  const user = useAuthStore((state) => state.user);
  const items = useItemStore((state) => state.items);
  const vaults = useVaultStore((state) => state.vaults);
  const [copied, setCopied] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);

  useEffect(() => {
    if (user) void fetchShares(user.id);
  }, [user?.id]);

  const nameOf = (share: Share) =>
    (share.shareType === "vault"
      ? vaults.find(({ id }) => id === share.vaultId)?.name
      : items.find(({ id }) => id === share.itemId)?.name) ??
    (share.shareType === "vault" ? "Deleted vault" : "Deleted item");

  const copy = async (share: Share) => {
    try {
      const { masterKey } = useAuthStore.getState();
      if (!masterKey) throw new Error("The vault is locked");
      await navigator.clipboard.writeText(await getShareUrl(share.id, masterKey));
      setCopied(share.id);
      setTimeout(() => setCopied(null), 2000);
    } catch (error) {
      console.error("Copy share link:", error);
      toastError("The link was not copied. Please try again.");
    }
  };

  const stop = async (share: Share) => {
    const sure = await ask({
      title: "Stop sharing?",
      message: `The link to “${nameOf(share)}” stops working at once. People who opened it may have a copy.`,
      confirmText: "Stop sharing",
      type: "warning",
    });
    if (!sure) return;
    try {
      await revokeShare(share.id);
      toast("The link no longer works");
      if (user) void fetchShares(user.id);
    } catch (error) {
      console.error("Stop share:", error);
      toastError("The link still works. Check your connection and try again.");
    }
  };

  const shown = onlyOpen ? shares.filter((share) => shareStatus(share) === "active") : shares;

  return (
    <div className="max-w-[var(--size-page)] mx-auto">
      <BackLink to="/vaults">Vaults</BackLink>
      <div className="mt-1 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-title text-ink">Shared links</h1>
          <p className="mt-0.5 text-label text-dim">To share, open an item and choose Share.</p>
        </div>
        {shares.length > 0 && (
          <Tabs
            label="Show"
            value={onlyOpen ? "open" : "all"}
            onChange={(next) => setOnlyOpen(next === "open")}
            tabs={[
              { value: "all", label: "All" },
              { value: "open", label: "Open" },
            ]}
          />
        )}
      </div>

      {isLoading && shares.length === 0 ? (
        <Skeleton rows={4} />
      ) : shown.length === 0 ? (
        <div className={`${cardClass} p-6 md:p-8`}>
          <Link2 size={24} className="mb-3 text-acc" />
          <p className="text-body-strong text-ink">{onlyOpen ? "No open links" : "You have not shared anything"}</p>
          <p className="mt-1 text-body text-dim">To share something, choose Share in the menu of an item or a vault.</p>
        </div>
      ) : (
        <div className={`${cardClass} overflow-hidden`}>
          {shown.map((share) => {
            const status = shareStatus(share);
            const limit = share.oneTimeAccess ? 1 : share.maxViews;
            const opened = share.viewCount || 0;
            const detail = [
              `Opened ${opened}${limit ? ` of ${limit}` : ""} ${opened === 1 && !limit ? "time" : "times"}`,
              share.expiresAt ? `Ends ${formatDate(share.expiresAt)}` : "No end date",
              share.passwordProtected ? "Asks for a password" : "",
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <QuickRow
                key={share.id}
                tile={<span className="hk-ibox"><Link2 size={17} /></span>}
                name={nameOf(share)}
                detail={detail}
              >
                <div className="flex items-center gap-2 shrink-0">
                  <Tag tone={STATUS[status].tone}>{STATUS[status].text}</Tag>
                  {status === "active" && (
                    <>
                      <IconButton
                        label={copied === share.id ? "Copied" : "Copy link"}
                        onClick={() => void copy(share)}
                      >
                        {copied === share.id ? <Check size={16} className="text-ok" /> : <Copy size={16} />}
                      </IconButton>
                      <Button variant="dangerOutline" onClick={() => void stop(share)}>
                        <Ban size={15} /> Stop
                      </Button>
                    </>
                  )}
                </div>
              </QuickRow>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Shares;
