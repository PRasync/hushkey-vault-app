import React, { useEffect, useState } from "react";
import { Database, Loader2, ScanFace } from "lucide-react";
import { BiometricService, BiometricCancelledError } from "../services/biometric";
import { useAuthStore } from "../stores/auth";
import { AuthCard, buttonClass, secondaryButtonClass, StepHeader } from "./auth/AuthCard";
import { SetPin } from "./auth/SetPin";

type Step = "pin" | "biometric" | "samples";

/** After the vault is open on a new device: PIN, biometrics, sample items */
const DeviceSetup: React.FC = () => {
  const {
    user, masterKey, deviceSetup, setDevicePin, enableBiometric, finishDeviceSetup,
  } = useAuthStore();
  const [step, setStep] = useState<Step>("pin");
  const [canUseBiometric, setCanUseBiometric] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    BiometricService.isAvailable().then(setCanUseBiometric);
  }, []);

  const afterBiometric = () => {
    setError("");
    if (deviceSetup?.isNewAccount) setStep("samples");
    else finishDeviceSetup();
  };

  const savePin = async (pin: string) => {
    await setDevicePin(pin);
    if (canUseBiometric) setStep("biometric");
    else afterBiometric();
  };

  const run = async (action: () => Promise<void>, next: () => void) => {
    setBusy(true);
    setError("");
    try {
      await action();
      next();
    } catch (err: any) {
      if (!(err instanceof BiometricCancelledError)) setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const addSamples = async () => {
    const { loadSampleData } = await import("../services/sampleDataLoader");
    await loadSampleData(user!.id, masterKey!);
  };

  return (
    <AuthCard subtitle="Set up this device">
      {step === "pin" && <SetPin onDone={savePin} />}
      {step === "biometric" && (
        <div className="flex flex-col gap-4">
          <StepHeader icon={<ScanFace size={28} />} title="Unlock with biometrics?">
            Use your fingerprint or face on this device. Your PIN keeps working.
          </StepHeader>
          {error && <p className="text-red-400 text-sm text-center">{error}</p>}
          <button className={buttonClass} disabled={busy} onClick={() => run(enableBiometric, afterBiometric)}>
            {busy && <Loader2 size={18} className="animate-spin" />} Turn on
          </button>
          <button className={secondaryButtonClass} disabled={busy} onClick={afterBiometric}>
            PIN only
          </button>
        </div>
      )}
      {step === "samples" && (
        <div className="flex flex-col gap-4">
          <StepHeader icon={<Database size={28} />} title="Add sample items?">
            One vault with 3 examples, to look around.
          </StepHeader>
          {error && <p className="text-red-400 text-sm text-center">{error}</p>}
          <button className={buttonClass} disabled={busy} onClick={finishDeviceSetup}>
            Start with an empty vault
          </button>
          <button className={secondaryButtonClass} disabled={busy} onClick={() => run(addSamples, finishDeviceSetup)}>
            {busy && <Loader2 size={18} className="animate-spin" />} Add sample items
          </button>
        </div>
      )}
    </AuthCard>
  );
};

export default DeviceSetup;
