import React, { useState } from "react";
import { KeyRound, Sparkles } from "lucide-react";
import { checkPassphrase, cleanPassphrase, suggestPassphrase } from "../../services/vaultKey";
import { StepHeader } from "./AuthCard";
import { PassphraseInput } from "./PassphraseInput";
import { Button } from "../ui/Button";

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
      <StepHeader icon={<KeyRound size={24} />} title="Create a passphrase">
        {children ??
          "You type it once on each new device. Capital letters do not matter. Do not use the password you sign in with."}
      </StepHeader>
      <Button large className="w-full" onClick={suggest}>
        <Sparkles size={16} /> {suggested ? "Suggest another" : "Suggest a strong one"}
      </Button>
      {suggested && suggested === passphrase && (
        <div className="bg-well border border-line rounded-control p-4 text-center shadow-well">
          <p data-testid="suggested" className="text-value font-medium text-ink select-all">{suggested}</p>
          <p className="text-label text-dim mt-2">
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
      {error && <p role="alert" className="text-label text-fix text-center">{error}</p>}
      <Button variant="primary" large busy={busy} className="w-full" type="submit" disabled={!passphrase || !again}>
        {button}
      </Button>
    </form>
  );
};
