import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Ban, Check, Copy, Link2, Lock } from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { ask, toast, toastError } from "../stores/feedback";
import { useItemStore } from "../stores/itemStore";
import { useShareStore } from "../stores/shareStore";
import { useVaultStore } from "../stores/vaultStore";
import { formatDate } from "../utils/dateUtils";
import { shareStatus, ShareStatus } from "../utils/shareStatus";
import type { Share } from "../../types";

const STATUS: Record<ShareStatus, { text: string; className: string }> = {
  active: { text: "Open", className: "bg-green-900/40 text-green-300" },
  expired: { text: "Expired", className: "bg-gray-800 text-gray-300" },
  used: { text: "All views used", className: "bg-gray-800 text-gray-300" },
  revoked: { text: "Stopped", className: "bg-red-900/40 text-red-300" },
};

const buttonClass =
  "min-h-[44px] flex-1 px-3 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2";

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
  const tab = (chosen: boolean) =>
    `min-h-[40px] px-4 rounded-lg text-sm font-medium transition-colors ${chosen ? "bg-gray-800 text-white" : "text-gray-400 hover:text-white"}`;

  return (
    <div>
      <Link to="/vaults" className="min-h-[44px] inline-flex items-center gap-2 text-gray-300 hover:text-white">
        <ArrowLeft size={18} /> Vaults
      </Link>
      <div className="mt-1 mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">Shared links</h1>
        {shares.length > 0 && (
          <div className="inline-flex gap-1 p-1 rounded-xl bg-gray-900 border border-gray-800" role="group" aria-label="Show">
            <button aria-pressed={!onlyOpen} onClick={() => setOnlyOpen(false)} className={tab(!onlyOpen)}>All</button>
            <button aria-pressed={onlyOpen} onClick={() => setOnlyOpen(true)} className={tab(onlyOpen)}>Open</button>
          </div>
        )}
      </div>

      {isLoading && shares.length === 0 ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Loading">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-40 bg-gray-900 border border-gray-800 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="p-6 md:p-8 bg-gray-900 border border-gray-800 rounded-2xl">
          <Link2 size={24} className="mb-3 text-primary-300" />
          <p className="font-medium text-white">{onlyOpen ? "No open links" : "You have not shared anything"}</p>
          <p className="mt-1 text-sm text-gray-400">To share something, choose Share in the menu of an item or a vault.</p>
        </div>
      ) : (
        <ul className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {shown.map((share) => {
            const status = shareStatus(share);
            const limit = share.oneTimeAccess ? 1 : share.maxViews;
            return (
              <li key={share.id} className="flex flex-col p-4 bg-gray-900 border border-gray-800 rounded-2xl">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-bold text-white break-words min-w-0">{nameOf(share)}</h2>
                  <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium ${STATUS[status].className}`}>
                    {STATUS[status].text}
                  </span>
                </div>
                <dl className="mt-3 mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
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
                    <button onClick={() => copy(share)} className={`${buttonClass} bg-gray-800 hover:bg-gray-750 border border-gray-700 text-white`}>
                      {copied === share.id ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
                      {copied === share.id ? "Copied" : "Copy link"}
                    </button>
                    <button onClick={() => stop(share)} className={`${buttonClass} border border-red-500/40 text-red-300 hover:bg-red-950/60`}>
                      <Ban size={16} /> Stop
                    </button>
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
