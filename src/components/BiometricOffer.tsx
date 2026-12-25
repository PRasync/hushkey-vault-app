import React, { useState } from "react";
import { ScanFace, X } from "lucide-react";
import { BiometricCancelledError, BiometricService } from "../services/biometric";
import { useAuthStore } from "../stores/auth";
import { toast, toastError } from "../stores/feedback";
import { IconButton } from "./ui/IconButton";
import { Button } from "./ui/Button";

let available: boolean | undefined;

/** Asks the device once. The home page waits for this, so that nothing moves later. */
export async function canOfferBiometric(): Promise<void> {
  available ??= await BiometricService.isAvailable();
}

/** Offers to unlock with a fingerprint or face. Once on each device, until it is answered. */
export const BiometricOffer: React.FC = () => {
  const { user, hasBiometric, enableBiometric } = useAuthStore();
  const place = `hushkey_biometric_offer_${user?.id}`;
  const [answered, setAnswered] = useState(() => !!localStorage.getItem(place));
  const [busy, setBusy] = useState(false);

  if (!user || !available || hasBiometric || answered) return null;

  const dismiss = () => {
    localStorage.setItem(place, "no");
    setAnswered(true);
  };

  const turnOn = async () => {
    setBusy(true);
    try {
      await enableBiometric();
      localStorage.setItem(place, "yes");
      toast("Done. Next time you can unlock with your fingerprint or face.");
    } catch (error: any) {
      if (!(error instanceof BiometricCancelledError)) toastError(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Unlock faster" className="p-4 flex items-center gap-4 bg-primary-900/30 border border-primary-500/40 rounded-2xl">
      <ScanFace size={24} className="shrink-0 text-primary-300" />
      <div className="flex-1 min-w-0">
        <p className="font-medium text-white">Unlock with your fingerprint or face</p>
        <p className="text-gray-300">Your PIN keeps working.</p>
      </div>
      <Button variant="primary" busy={busy}
        onClick={turnOn}>
        Turn on
      </Button>
      <IconButton label="Not now" onClick={dismiss}><X size={18} /></IconButton>
    </section>
  );
};
