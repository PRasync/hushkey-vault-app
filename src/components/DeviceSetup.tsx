import React, { useState } from "react";
import { Database } from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { AuthCard, StepHeader } from "./auth/AuthCard";
import { SetPin } from "./auth/SetPin";
import { Button } from "./ui/Button";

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
          <StepHeader icon={<Database size={24} />} title="Add sample items?">
            One vault with 3 examples, to look around.
          </StepHeader>
          {error && <p role="alert" className="text-label text-fix text-center">{error}</p>}
          <Button variant="primary" large className="w-full" disabled={busy} onClick={finishDeviceSetup}>
            Start with an empty vault
          </Button>
          <Button large busy={busy} className="w-full" onClick={addSamples}>
            Add sample items
          </Button>
        </div>
      )}
    </AuthCard>
  );
};

export default DeviceSetup;
