import React, { useState } from "react";
import { ScanFace, X } from "lucide-react";
import { BiometricCancelledError, BiometricService } from "../services/biometric";
import { useAuthStore } from "../stores/auth";
import { toast, toastError } from "../stores/feedback";
import { IconButton } from "./ui/IconButton";
import { Button } from "./ui/Button";
import { cardClass } from "./ui/styles";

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
    <section aria-label="Unlock faster" className={`${cardClass} p-4 flex items-center gap-4`}>
      <div className="hk-ibox text-acc">
        <ScanFace size={20} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-body-strong text-ink">Unlock with your fingerprint or face</p>
        <p className="text-label text-dim">Your PIN keeps working.</p>
      </div>
      <Button variant="primary" busy={busy}
        onClick={turnOn}>
        Turn on
      </Button>
      <IconButton label="Not now" onClick={dismiss}><X size={18} /></IconButton>
    </section>
  );
};
