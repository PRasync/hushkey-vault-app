import React, { useState } from "react";
import { newRecoveryCode } from "../../services/vaultKey";
import { useAuthStore } from "../../stores/auth";
import { AuthCard, linkClass } from "./AuthCard";
import { NewPassphrase } from "./NewPassphrase";
import { RecoveryCode } from "./RecoveryCode";

/** A new passphrase, then a new recovery code. Nothing is saved before the end. */
export const PassphraseAndCode: React.FC<{
  onDone: (passphrase: string, recoveryCode: string) => Promise<void>;
  button: string;
  children?: React.ReactNode;
  /** Leave without a new passphrase. Hidden once the code is shown. */
  onSkip?: () => void;
}> = ({ onDone, button, children, onSkip }) => {
  const [passphrase, setPassphrase] = useState<string | null>(null);
  const [code] = useState(newRecoveryCode);

  if (passphrase === null) {
    return (
      <div className="flex flex-col gap-4">
        <NewPassphrase onDone={setPassphrase}>{children}</NewPassphrase>
        {onSkip && (
          <button onClick={onSkip} className={linkClass}>
            Remind me next time
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <RecoveryCode code={code} onDone={() => onDone(passphrase, code)} button={button} />
      <button className={linkClass} onClick={() => setPassphrase(null)}>
        Change passphrase
      </button>
    </div>
  );
};

/** For accounts from before 1.2, and after a recovery */
const ProtectVault: React.FC = () => {
  const { protect, protectVault, postponeUpgrade } = useAuthStore();
  const recovered = protect === "recovered";

  return (
    <AuthCard subtitle={recovered ? "Set a new passphrase" : "Make your vault safer"}>
      <PassphraseAndCode
        onDone={protectVault}
        button="Finish"
        onSkip={recovered ? undefined : postponeUpgrade}
      >
        {recovered
          ? "Your vault is open. Your old passphrase and recovery code stop working after this step."
          : "A 6-digit PIN alone is too short to protect your vault on the server. Your data stays as it is, and you keep your PIN on this device."}
      </PassphraseAndCode>
    </AuthCard>
  );
};

export default ProtectVault;
