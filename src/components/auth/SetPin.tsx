import React, { useState } from "react";
import { Lock } from "lucide-react";
import { StepHeader } from "./AuthCard";
import { PinPad } from "./PinPad";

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

  return (
    <div className="flex flex-col items-center gap-4">
      <StepHeader icon={<Lock size={28} />} title={first ? "Confirm your PIN" : "Set a PIN for this device"}>
        {first
          ? "Enter the same 6 digits again"
          : "It opens the vault on this device only. New devices ask for your passphrase."}
      </StepHeader>
      <p role="alert" className="text-red-400 text-sm min-h-5 text-center">{error}</p>
      <PinPad
        pin={pin}
        onChange={(next) => { setPin(next); if (next) setError(""); }}
        onComplete={complete}
        busy={busy}
      />
      {first && !busy && (
        <button className="tap text-sm text-gray-300 hover:text-white" onClick={() => startAgain("")}>
          Choose another PIN
        </button>
      )}
    </div>
  );
};
