import React, { useState } from "react";
import { KeyRound, Loader2, Sparkles } from "lucide-react";
import { checkPassphrase, cleanPassphrase, suggestPassphrase } from "../../services/vaultKey";
import { buttonClass, secondaryButtonClass, StepHeader } from "./AuthCard";
import { PassphraseInput } from "./PassphraseInput";

interface NewPassphraseProps {
  onDone: (passphrase: string) => void | Promise<void>;
  button?: string;
  children?: React.ReactNode;
}

/** Choose a passphrase, or take a suggested one, and enter it again */
export const NewPassphrase: React.FC<NewPassphraseProps> = ({
  onDone, button = "Continue", children,
}) => {
  const [passphrase, setPassphrase] = useState("");
  const [again, setAgain] = useState("");
  const [suggested, setSuggested] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const suggest = async () => {
    const words = await suggestPassphrase();
    setPassphrase(words);
    setSuggested(words);
    setAgain("");
    setError("");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problem = checkPassphrase(passphrase);
    if (problem) return setError(problem);
    if (cleanPassphrase(passphrase) !== cleanPassphrase(again)) {
      return setError("The two passphrases are different");
    }
    setBusy(true);
    setError("");
    try {
      await onDone(passphrase);
    } catch (err: any) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <StepHeader icon={<KeyRound size={28} />} title="Create a passphrase">
        {children ??
          "You type it once on each new device. Capital letters do not matter. Do not use the password you sign in with."}
      </StepHeader>
      <button type="button" onClick={suggest} className={secondaryButtonClass}>
        <Sparkles size={16} /> {suggested ? "Suggest another" : "Suggest a strong one"}
      </button>
      {suggested && suggested === passphrase && (
        <div className="bg-gray-950 border border-gray-700 rounded-lg p-4 text-center">
          <p data-testid="suggested" className="text-lg text-white select-all">{suggested}</p>
          <p className="text-sm text-amber-300 mt-2">
            Write these words down on paper before you go on.
          </p>
        </div>
      )}
      <PassphraseInput
        value={passphrase}
        onChange={(value) => { setPassphrase(value); setError(""); }}
        placeholder="Passphrase"
        disabled={busy}
      />
      <PassphraseInput
        value={again}
        onChange={(value) => { setAgain(value); setError(""); }}
        placeholder="Repeat passphrase"
        wordHelp={!!suggested}
        disabled={busy}
      />
      {error && <p role="alert" className="text-red-400 text-sm text-center">{error}</p>}
      <button type="submit" disabled={busy || !passphrase || !again} className={buttonClass}>
        {busy && <Loader2 size={18} className="animate-spin" />}
        {button}
      </button>
    </form>
  );
};
