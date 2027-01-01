import React, { useEffect, useState } from "react";
import { AlertCircle, Check, Copy, Lock, Scan } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Item, Vault } from "../../types";
import { buildVaultShare, EMPTY_VAULT } from "../services/vaultShare";
import { useAuthStore } from "../stores/auth";
import { useShareStore } from "../stores/shareStore";
import { Button } from "./ui/Button";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { SceneBanner } from "./ui/SceneWindow";
import { FieldGroup } from "./ui/FieldGroup";
import { Switch } from "./ui/Switch";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: Item | Vault | null; // Can share an Item or a Vault
  type: "item" | "vault";
}

const ShareModal: React.FC<ShareModalProps> = ({ isOpen, onClose, item, type }) => {
  const { createShare } = useShareStore();
  const { user, masterKey } = useAuthStore();

  const [shareUrl, setShareUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [expiry, setExpiry] = useState("24h");
  const [maxViews, setMaxViews] = useState<number | undefined>(undefined);
  const [oneTimeAccess, setOneTimeAccess] = useState(false);
  const [passwordProtected, setPasswordProtected] = useState(false);
  const [password, setPassword] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setShareUrl("");
      setError("");
      setPasswordProtected(false);
      setPassword("");
      setOneTimeAccess(false);
    }
  }, [isOpen]);

  const getExpiryDate = () => {
    const now = new Date();
    switch (expiry) {
      case "1h": return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
      case "24h": return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
      case "7d": return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
      case "30d": return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
      default: return undefined;
    }
  };

  const generateLink = async () => {
    if (!user || !item || !masterKey) return;

    if (passwordProtected && !password) {
      setError("Enter a password for the link");
      return;
    }

    setIsGenerating(true);
    setError("");

    try {
      const content = type === "vault" ? await buildVaultShare(item as Vault, masterKey) : item;
      const { token, key } = await createShare(
        user.id,
        type,
        content,
        masterKey,
        {
          itemId: type === "item" ? item.id : undefined,
          vaultId: type === "vault" ? item.id : undefined,
          shareMethod: "url",
          expiresAt: getExpiryDate(),
          maxViews,
          oneTimeAccess,
          passwordProtected,
          password: passwordProtected ? password : undefined,
        }
      );

      const url = `${window.location.origin}/#/share/${token}#${key}`;
      setShareUrl(url);
    } catch (err) {
      const isEmptyVault = err instanceof Error && err.message === EMPTY_VAULT;
      setError(isEmptyVault ? EMPTY_VAULT : "The link was not made. Check your connection and try again.");
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  if (!isOpen || !item) return null;

  return (
    <Dialog label={`Share ${item.name}`} onClose={onClose} className="max-w-md overflow-hidden">
      <SceneBanner object={passwordProtected ? "bottleSealed" : "bottle"} />
      <DialogHeader title={type === "vault" ? "Share vault" : "Share item"} text={item.name} onClose={onClose} />

      <div className="p-6 space-y-4 overflow-y-auto">
        {error && (
          <div className="bg-fixbg rounded-control p-3 flex items-center gap-2 text-fix text-label font-semibold">
            <AlertCircle size={16} className="shrink-0" />
            {error}
          </div>
        )}

        {!shareUrl ? (
          <>
            <p className="text-body text-dim">
              {type === "vault"
                ? "Anyone with the link can see every password in this vault."
                : "Anyone with the link can see this item."}
            </p>

            <FieldGroup>
              <label htmlFor="expires-in" className="hk-field hk-field-half hk-field-top">
                <span>Ends after</span>
                <select
                  id="expires-in"
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  className="focus-visible:!shadow-none"
                >
                  <option value="1h">1 hour</option>
                  <option value="24h">24 hours</option>
                  <option value="7d">7 days</option>
                  <option value="30d">30 days</option>
                </select>
              </label>

              <label htmlFor="max-views" className="hk-field hk-field-half hk-field-top">
                <span>Can be opened</span>
                <select
                  id="max-views"
                  value={maxViews || ""}
                  onChange={(e) => setMaxViews(e.target.value ? Number(e.target.value) : undefined)}
                  className="focus-visible:!shadow-none"
                >
                  <option value="">No limit</option>
                  <option value="1">1 time</option>
                  <option value="5">5 times</option>
                  <option value="10">10 times</option>
                </select>
              </label>
            </FieldGroup>

            <FieldGroup>
              <div className="hk-field flex items-center justify-between gap-3 cursor-default">
                <div className="min-w-0">
                  <div className="text-body-strong text-ink">Works only once</div>
                </div>
                <Switch
                  label="Works only once"
                  checked={oneTimeAccess}
                  onChange={setOneTimeAccess}
                />
              </div>
              <div className="hk-field flex items-center justify-between gap-3 cursor-default">
                <div className="min-w-0">
                  <div className="text-body-strong text-ink">Ask for a password</div>
                  <div className="text-label text-dim">Tell it to them in another way</div>
                </div>
                <Switch
                  label="Ask for a password"
                  checked={passwordProtected}
                  onChange={setPasswordProtected}
                />
              </div>
            </FieldGroup>

            {passwordProtected && (
              <FieldGroup>
                <label htmlFor="share-password" className="hk-field">
                  <span>Password for the link</span>
                  <div className="flex items-center gap-2">
                    <Lock size={15} className="text-dim shrink-0" />
                    <input
                      id="share-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter a password"
                      className="focus-visible:!shadow-none"
                    />
                  </div>
                </label>
              </FieldGroup>
            )}

            <Button variant="primary" className="w-full" onClick={generateLink} busy={isGenerating}>
              Make link
            </Button>
          </>
        ) : (
          <>
            <div className="flex flex-col items-center justify-center p-6 bg-white rounded-card">
              <QRCodeSVG value={shareUrl} size={200} />
              <div className="text-black text-label font-semibold mt-4 flex items-center gap-1.5 bg-black/5 px-3 py-1 rounded-pill">
                <Scan size={14} /> Scan to open
              </div>
            </div>

            <div className="flex gap-2">
              <div className="flex-1 bg-well shadow-well border border-divider rounded-control px-3 py-2.5 text-ink truncate font-mono text-label select-all">
                {shareUrl}
              </div>
              <Button aria-label="Copy link" onClick={handleCopy}>
                {copied ? <Check size={18} className="text-ok" /> : <Copy size={18} />}
              </Button>
            </div>

            <p className="text-body text-dim">
              Ends {new Date(getExpiryDate()!).toLocaleString()}
              {oneTimeAccess ? ", or after it is opened once" : maxViews ? `, or after it is opened ${maxViews} times` : ""}.
              {passwordProtected && " It asks for your password."}
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
};

export default ShareModal;