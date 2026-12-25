import React, { useEffect, useState } from "react";
import { Loader2, ScanFace, X } from "lucide-react";
import { BiometricCancelledError, BiometricService } from "../services/biometric";
import { useAuthStore } from "../stores/auth";
import { toast, toastError } from "../stores/feedback";
import { IconButton } from "./ui/IconButton";

/** Offers to unlock with a fingerprint or face. Once on each device, until it is answered. */
export const BiometricOffer: React.FC = () => {
  const { user, hasBiometric, enableBiometric } = useAuthStore();
  const place = `hushkey_biometric_offer_${user?.id}`;
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || hasBiometric || localStorage.getItem(place)) return;
    let active = true;
    BiometricService.isAvailable().then((available) => active && setVisible(available), () => {});
    return () => { active = false; };
  }, [user?.id, hasBiometric]);

  if (!visible || hasBiometric) return null;

  const dismiss = () => {
    localStorage.setItem(place, "no");
    setVisible(false);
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
        <p className="text-sm text-gray-300">On this device only. Your PIN keeps working.</p>
      </div>
      <button
        onClick={turnOn}
        disabled={busy}
        className="tap h-9 px-4 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors disabled:opacity-70"
      >
        {busy && <Loader2 size={16} className="animate-spin" />} Turn on
      </button>
      <IconButton label="Not now" onClick={dismiss}><X size={18} /></IconButton>
    </section>
  );
};
