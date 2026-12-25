import React, { useState } from "react";
import { Database, Loader2 } from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { AuthCard, buttonClass, secondaryButtonClass, StepHeader } from "./auth/AuthCard";
import { SetPin } from "./auth/SetPin";

/**
 * After the vault is open on a new device: the PIN, and sample items for a new
 * account. The home page offers biometrics later, to keep this short.
 */
const DeviceSetup: React.FC = () => {
  const { user, masterKey, deviceSetup, setDevicePin, finishDeviceSetup } = useAuthStore();
  const [step, setStep] = useState<"pin" | "samples">("pin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const savePin = async (pin: string) => {
    await setDevicePin(pin);
    if (deviceSetup?.isNewAccount) setStep("samples");
    else finishDeviceSetup();
  };

  const addSamples = async () => {
    setBusy(true);
    setError("");
    try {
      const { loadSampleData } = await import("../services/sampleDataLoader");
      await loadSampleData(user!.id, masterKey!);
      finishDeviceSetup();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthCard subtitle={step === "samples" ? "Your vault is ready" : deviceSetup?.isNewAccount ? "Almost done" : "Last step"}>
      {step === "pin" ? (
        <SetPin onDone={savePin} />
      ) : (
        <div className="flex flex-col gap-4">
          <StepHeader icon={<Database size={28} />} title="Add sample items?">
            One vault with 3 examples, to look around.
          </StepHeader>
          {error && <p role="alert" className="text-red-400 text-sm text-center">{error}</p>}
          <button className={buttonClass} disabled={busy} onClick={finishDeviceSetup}>
            Start with an empty vault
          </button>
          <button className={secondaryButtonClass} disabled={busy} onClick={addSamples}>
            {busy && <Loader2 size={18} className="animate-spin" />} Add sample items
          </button>
        </div>
      )}
    </AuthCard>
  );
};

export default DeviceSetup;
