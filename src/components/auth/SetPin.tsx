import React, { useState } from "react";
import { Lock } from "lucide-react";
import { StepHeader, linkClass } from "./AuthCard";
import { PinBoxes } from "./PinBoxes";

const PIN_LENGTH = 6;

/** 111111, 123456 and 987654 are the first ones people try */
const isWeakPin = (pin: string) => {
  const steps = new Set([...pin].slice(1).map((digit, i) => Number(digit) - Number(pin[i])));
  return steps.size === 1 && [0, 1, -1].includes([...steps][0]);
};

/** Choose a PIN and enter it again */
export const SetPin: React.FC<{ onDone: (pin: string) => Promise<void> }> = ({ onDone }) => {
  const [first, setFirst] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const startAgain = (message: string) => {
    setFirst("");
    setPin("");
    setError(message);
  };

  const complete = async (entered: string) => {
    if (!first) {
      if (isWeakPin(entered)) return startAgain("This PIN is too easy to guess");
      setFirst(entered);
      setPin("");
      return;
    }
    if (entered !== first) return startAgain("The PINs did not match. Please start again.");
    setBusy(true);
    try {
      await onDone(entered);
    } catch (err: any) {
      startAgain(err.message || "The PIN was not saved. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleChange = (next: string) => {
    if (busy) return;
    setPin(next);
    if (next) setError("");
    if (next.length === PIN_LENGTH) {
      setTimeout(() => void complete(next), 100);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <StepHeader icon={<Lock size={24} />} title={first ? "Confirm your PIN" : "Choose a new PIN"}>
        {first
          ? "Enter the same 6 digits again"
          : "6 digits, for this device only. New devices ask for your passphrase."}
      </StepHeader>
      <PinBoxes
        length={PIN_LENGTH}
        value={pin}
        onChange={handleChange}
        label={first ? "Confirm your PIN" : "Choose a new PIN"}
        disabled={busy}
        error={!!error}
        autoFocus
      />
      <div className="flex items-center gap-2" aria-hidden="true">
        <span className={`h-1.5 w-6 rounded-full transition-colors ${!first ? "bg-lamp" : "bg-acc"}`} />
        <span className={`h-1.5 w-6 rounded-full transition-colors ${first ? "bg-lamp" : "bg-line"}`} />
      </div>
      <p role="alert" className="text-label text-fix min-h-5 text-center">{error}</p>
      {first && !busy && (
        <button type="button" className={linkClass} onClick={() => startAgain("")}>
          Choose another PIN
        </button>
      )}
    </div>
  );
};
