import React, { useState } from "react";
import { Check, Copy, Download, LifeBuoy, Loader2 } from "lucide-react";
import { cleanRecoveryCode } from "../../services/vaultKey";
import { buttonClass, inputClass, secondaryButtonClass, StepHeader } from "./AuthCard";

interface RecoveryCodeProps {
  code: string;
  onDone: () => Promise<void>;
  button: string;
}

/** Show the recovery code once, and check that the user saved it */
export const RecoveryCode: React.FC<RecoveryCodeProps> = ({ code, onDone, button }) => {
  const [typed, setTyped] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const download = () => {
    const text = `HushKey recovery code\n\n${code}\n\nMade on ${new Date().toLocaleDateString()}.\nIt opens your vault if you forget your passphrase. Keep it private, and not only on your phone or computer.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "hushkey-recovery-code.txt";
    link.click();
    URL.revokeObjectURL(url);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cleanRecoveryCode(typed) !== cleanRecoveryCode(code).slice(-5)) {
      return setError("That is not the last part of the code");
    }
    setBusy(true);
    setError("");
    try {
      await onDone();
    } catch (err: any) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <StepHeader icon={<LifeBuoy size={28} />} title="Save your recovery code">
        It is the only way back in if you forget your passphrase. Nobody can send it to you again.
      </StepHeader>
      <div
        data-testid="recovery-code"
        className="font-mono text-lg text-white text-center tracking-wider bg-gray-950 border border-gray-700 rounded-lg p-4 break-words select-all"
      >
        {code}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={copy} className={secondaryButtonClass}>
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy"}
        </button>
        <button type="button" onClick={download} className={secondaryButtonClass}>
          <Download size={16} /> Save file
        </button>
      </div>
      <label className="text-sm text-gray-400">
        After you saved it, type the last 5 characters:
        <input
          type="text"
          value={typed}
          onChange={(e) => { setTyped(e.target.value); setError(""); }}
          aria-label="Last 5 characters"
          className={`${inputClass} mt-2 font-mono text-center tracking-widest`}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={busy}
        />
      </label>
      {error && <p role="alert" className="text-red-400 text-sm text-center">{error}</p>}
      <button type="submit" disabled={busy || !typed} className={buttonClass}>
        {busy && <Loader2 size={18} className="animate-spin" />}
        {busy ? "Securing your vault…" : button}
      </button>
    </form>
  );
};
