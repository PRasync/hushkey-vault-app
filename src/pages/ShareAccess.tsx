import React, { useEffect, useId, useState } from "react";
import { ChevronDown, Eye, EyeOff, Loader2, Lock, Shield, Unlink } from "lucide-react";
import { useShareStore, WrongSharePasswordError, type ShareInfo } from "../stores/shareStore";
import { parseShareLink } from "../utils/shareLink";
import { ItemTypeIcon, typeInText, typeLabel } from "../components/itemTypes";
import { ItemView } from "../components/item/ItemView";
import { IconButton } from "../components/ui/IconButton";
import type { Item } from "../../types";

/** What went wrong, in words that help the person who got the link */
const explain = (error: string): [title: string, text: string] => {
  if (/not found|expired|views|revoked/i.test(error)) {
    return ["This link does not work anymore", "It was used already, it has ended, or the sender stopped it. Ask the sender for a new link."];
  }
  if (/corrupted|missing/i.test(error)) {
    return ["A part of the link is missing", "Copy the whole link again, also what comes after the # sign."];
  }
  if (/too many/i.test(error)) return ["This link is closed", "The password was wrong too often. Ask the sender for a new link."];
  return ["This did not open", error];
};

/** Opening uses up the last view, so ask first */
const isLastView = (info: ShareInfo) =>
  info.one_time_access || (info.max_views !== null && info.max_views - info.view_count <= 1);

const Frame: React.FC<{ children: React.ReactNode; wide?: boolean }> = ({ children, wide }) => (
  <div className="min-h-[100dvh] bg-gray-950 flex flex-col">
    <header className="px-5 py-4 border-b border-gray-800">
      <p className="flex items-center gap-3 text-lg font-bold text-white">
        <img src="/hushkey-icon.png" alt="" width={32} height={32} className="rounded-lg bg-primary-600" /> HushKey
      </p>
    </header>
    <main className={`flex-1 w-full mx-auto px-4 py-8 md:py-12 ${wide ? "max-w-2xl" : "max-w-md"}`}>{children}</main>
    <footer className="px-5 py-6 text-center text-sm text-gray-400">
      Encrypted before it was sent. HushKey cannot read it.
    </footer>
  </div>
);

const cardClass = "bg-gray-900 border border-gray-800 rounded-2xl";

const ShareAccess: React.FC = () => {
  // The router decodes the path, so read the original link
  const { token, key } = parseShareLink(window.location.href);
  const { fetchShareInfo, openShare } = useShareStore();
  const id = useId();

  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const open = async (share: ShareInfo) => {
    setLoading(true);
    setPasswordError("");
    try {
      setData(await openShare(token!, key!, share, password));
      setInfo({ ...share, view_count: share.view_count + 1 });
    } catch (problem: any) {
      if (!(problem instanceof WrongSharePasswordError)) setError(problem.message);
      else if (problem.attemptsLeft > 0) {
        setPasswordError(`Wrong password. ${problem.attemptsLeft} ${problem.attemptsLeft === 1 ? "try" : "tries"} left.`);
      } else setError("Too many wrong passwords");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const load = async () => {
      if (!token || !key) throw new Error("Part of the link is missing");
      const share = await fetchShareInfo(token, key);
      setInfo(share);
      if (!share.password_protected && !isLastView(share)) await open(share);
    };
    load().catch((problem) => setError(problem.message)).finally(() => setLoading(false));
  }, [token]);

  if (error) {
    const [title, text] = explain(error);
    return (
      <Frame>
        <div className={`${cardClass} p-6`} role="alert">
          <Unlink size={28} className="mb-4 text-red-400" />
          <h1 className="text-xl font-bold text-white">{title}</h1>
          <p className="mt-2 text-gray-300">{text}</p>
        </div>
      </Frame>
    );
  }

  if (!info || (loading && !info.password_protected)) {
    return (
      <Frame>
        <p role="status" className="flex items-center justify-center gap-3 py-16 text-gray-300">
          <Loader2 size={20} className="animate-spin" /> Opening
        </p>
      </Frame>
    );
  }

  if (!data) {
    const needsPassword = info.password_protected;
    return (
      <Frame>
        <form
          onSubmit={(event) => { event.preventDefault(); void open(info); }}
          className={`${cardClass} p-6 space-y-5`}
        >
          <div>
            {needsPassword ? <Lock size={28} className="mb-4 text-primary-300" /> : <Shield size={28} className="mb-4 text-primary-300" />}
            <h1 className="text-xl font-bold text-white">{needsPassword ? "This link has a password" : "Someone shared this with you"}</h1>
            {needsPassword && <p className="mt-2 text-gray-300">Ask the sender for it.</p>}
          </div>
          {isLastView(info) && (
            <p className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 text-sm text-amber-200">
              You can open it only once. It is gone when you reload or close the page.
            </p>
          )}
          {needsPassword && (
            <div>
              <label htmlFor={`${id}-password`} className="block mb-1.5 text-sm font-medium text-gray-200">Password</label>
              <div className="relative">
                <input
                  id={`${id}-password`}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setPasswordError(""); }}
                  autoComplete="off"
                  autoFocus
                  aria-invalid={!!passwordError}
                  aria-describedby={passwordError ? `${id}-error` : undefined}
                  className="w-full h-10 bg-gray-950 border border-gray-700 aria-[invalid=true]:border-red-500 rounded-lg pl-3 pr-12 text-white focus:border-primary-500 outline-none"
                />
                <IconButton
                  label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1 top-1"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </IconButton>
              </div>
              {passwordError && <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-red-400">{passwordError}</p>}
            </div>
          )}
          <button
            type="submit"
            disabled={loading || (needsPassword && !password)}
            className="tap w-full h-9 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
          >
            {loading && <Loader2 size={18} className="animate-spin" />} Open
          </button>
        </form>
      </Frame>
    );
  }

  const isVault = info.share_type === "vault";
  const items: any[] = isVault ? (Array.isArray(data.items) ? data.items : []) : [data];
  // A shared item has no id of its own
  const asItem = (item: any, index: number) => ({ ...item, id: `shared-${index}` }) as Item;
  const ends = info.expires_at && new Date(info.expires_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  return (
    <Frame wide>
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-white [overflow-wrap:anywhere]">{data.name}</h1>
        <p className="mt-1 text-gray-400">
          {isVault ? `Shared vault, ${items.length} ${items.length === 1 ? "item" : "items"}` : `Shared ${typeInText(data.type)}`}
          {ends && `. The link works until ${ends}.`}
        </p>
        {(info.one_time_access || (info.max_views !== null && info.view_count >= info.max_views)) && (
          <p className="mt-4 p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 text-sm text-amber-200">
            Save what you need now. This link does not open again.
          </p>
        )}
      </div>

      {!isVault ? (
        <div className={`${cardClass} p-5 md:p-6`}><ItemView item={asItem(data, 0)} isShared /></div>
      ) : (
        <div className="space-y-3">
          {data.notes && <p className="mb-5 text-gray-200 whitespace-pre-wrap [overflow-wrap:anywhere]">{data.notes}</p>}
          {items.length === 0 && (
            <p className={`${cardClass} p-5 text-gray-300`}>This link has no items. Ask the sender for a new one.</p>
          )}
          {items.map((item, index) => (
            <details key={index} className={`${cardClass} group`}>
              <summary className="min-h-[64px] px-4 py-3 flex items-center gap-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-2xl">
                <ItemTypeIcon type={item.type} />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium text-white [overflow-wrap:anywhere]">{item.name}</span>
                  <span className="block text-sm text-gray-400">{typeLabel(item.type)}</span>
                </span>
                <ChevronDown size={18} className="text-gray-400 transition-transform group-open:rotate-180" />
              </summary>
              <div className="p-4 md:p-6 border-t border-gray-800"><ItemView item={asItem(item, index)} isShared /></div>
            </details>
          ))}
        </div>
      )}
    </Frame>
  );
};

export default ShareAccess;
