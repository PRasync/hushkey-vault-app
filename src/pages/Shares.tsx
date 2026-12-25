import React, { useEffect, useState } from "react";
import { Ban, Check, Copy, Link2, Lock } from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { ask, toast, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import { useShareStore } from "../stores/shareStore";
import { useVaultStore } from "../stores/vaultStore";
import { formatDate } from "../utils/dateUtils";
import { shareStatus, ShareStatus } from "../utils/shareStatus";
import type { Share } from "../../types";
import { Skeleton } from "../components/ui/Skeleton";
import { Tabs } from "../components/ui/Tabs";
import { BackLink } from "../components/ui/PageHeader";
import { Button } from "../components/ui/Button";
import { cardClass } from "../components/ui/styles";

const STATUS: Record<ShareStatus, { text: string; className: string }> = {
  active: { text: "Open", className: "bg-green-900/40 text-green-300" },
  expired: { text: "Expired", className: "bg-gray-800 text-gray-300" },
  used: { text: "All views used", className: "bg-gray-800 text-gray-300" },
  revoked: { text: "Stopped", className: "bg-red-900/40 text-red-300" },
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
    <div>
      <BackLink to="/vaults">Vaults</BackLink>
      <div className="mt-1 mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-bold text-white">Shared links</h1>
        {shares.length > 0 && (
          <Tabs label="Show" value={onlyOpen ? "open" : "all"} onChange={(next) => setOnlyOpen(next === "open")}
            tabs={[{ value: "all", label: "All" }, { value: "open", label: "Open" }]} />
        )}
      </div>

      {isLoading && shares.length === 0 ? (
        <Skeleton rows={4} />
      ) : shown.length === 0 ? (
        <div className={`${cardClass} p-6 md:p-8`}>
          <Link2 size={24} className="mb-3 text-primary-300" />
          <p className="font-medium text-white">{onlyOpen ? "No open links" : "You have not shared anything"}</p>
          <p className="mt-1 text-xs text-gray-400">To share something, choose Share in the menu of an item or a vault.</p>
        </div>
      ) : (
        <ul className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {shown.map((share) => {
            const status = shareStatus(share);
            const limit = share.oneTimeAccess ? 1 : share.maxViews;
            return (
              <li key={share.id} className={`${cardClass} flex flex-col p-4`}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-bold text-white break-words min-w-0">{nameOf(share)}</h2>
                  <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium ${STATUS[status].className}`}>
                    {STATUS[status].text}
                  </span>
                </div>
                <dl className="mt-3 mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                  <dt className="text-gray-400">Opened</dt>
                  <dd className="text-gray-200">{share.viewCount || 0}{limit ? ` of ${limit}` : ""} times</dd>
                  <dt className="text-gray-400">Ends</dt>
                  <dd className="text-gray-200">{share.expiresAt ? formatDate(share.expiresAt) : "Never"}</dd>
                  {share.passwordProtected && (
                    <>
                      <dt className="text-gray-400">Password</dt>
                      <dd className="text-gray-200 flex items-center gap-1.5"><Lock size={14} /> Needed</dd>
                    </>
                  )}
                </dl>
                {status === "active" && (
                  <div className="mt-auto flex gap-2">
                    <Button className="flex-1" onClick={() => copy(share)}>
                      {copied === share.id ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
                      {copied === share.id ? "Copied" : "Copy link"}
                    </Button>
                    <Button variant="dangerOutline" className="flex-1" onClick={() => stop(share)}>
                      <Ban size={16} /> Stop
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default Shares;
