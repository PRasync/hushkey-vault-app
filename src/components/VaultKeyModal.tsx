import React, { useEffect, useState } from "react";
import { KeyRound, LifeBuoy, Lock, ScanFace } from "lucide-react";
import { BiometricCancelledError, BiometricService } from "../services/biometric";
import { newRecoveryCode } from "../services/vaultKey";
import { useAuthStore } from "../stores/auth";
import { NewPassphrase } from "./auth/NewPassphrase";
import { PinBoxes } from "./auth/PinBoxes";
import { RecoveryCode } from "./auth/RecoveryCode";
import { SetPin } from "./auth/SetPin";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { SceneBanner } from "./ui/SceneWindow";
import { Button } from "./ui/Button";
import { SettingRow } from "./ui/SettingRow";
import { Switch } from "./ui/Switch";

type Task = "pin" | "passphrase" | "code";

const TITLES: Record<Task, string> = {
  pin: "Change PIN",
  passphrase: "Change passphrase",
  code: "New recovery code",
};

/** Settings: every way to unlock the vault */
export const VaultKeyModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const auth = useAuthStore();
  const [task, setTask] = useState<Task | null>(null);
  /** The current PIN, checked. It is needed for every change. */
  const [pin, setPin] = useState<string | null>(null);
  const [entered, setEntered] = useState("");
  const [code] = useState(newRecoveryCode);
  const [canUseBiometric, setCanUseBiometric] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    BiometricService.isAvailable().then(setCanUseBiometric);
  }, []);

  const start = (next: Task) => {
    setTask(next);
    setPin(null);
    setEntered("");
    setMessage(null);
  };

  const done = (text: string) => {
    setTask(null);
    setPin(null);
    setMessage({ ok: true, text });
  };

  const checkPin = async (value: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await auth.checkPin(value);
      setPin(value);
    } catch (err: any) {
      setMessage({ ok: false, text: err.message });
    } finally {
      setEntered("");
      setBusy(false);
    }
  };

  const toggleBiometric = async () => {
    setBusy(true);
    setMessage(null);
    try {
      if (auth.hasBiometric) await auth.disableBiometric();
      else await auth.enableBiometric();
    } catch (err: any) {
      if (!(err instanceof BiometricCancelledError)) setMessage({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const title = task ? TITLES[task] : "Unlock methods";
  const back = () => { setTask(null); setMessage(null); };

  let content: React.ReactNode;
  if (!task) {
    content = auth.account === "legacy" ? (
      <div className="flex flex-col gap-4 p-6">
        <p className="text-body text-dim">
          Your vault still depends on the PIN alone. Set a passphrase and a recovery code to
          protect it better. You can change your PIN after that.
        </p>
        <Button variant="primary" large className="w-full" onClick={auth.startUpgrade}>
          Set passphrase and recovery code
        </Button>
      </div>
    ) : (
      <div className="divide-y divide-divider">
        <SettingRow icon={Lock} title="Change PIN" onOpen={() => start("pin")} />
        <SettingRow icon={KeyRound} title="Change passphrase" onOpen={() => start("passphrase")} />
        <SettingRow icon={LifeBuoy} title="New recovery code" text="The old one stops working" onOpen={() => start("code")} />
        <SettingRow icon={ScanFace} title="Fingerprint or face" text={canUseBiometric || auth.hasBiometric ? undefined : "Not available here"}>
          <Switch label="Fingerprint or face" checked={auth.hasBiometric} onChange={toggleBiometric}
            disabled={busy || (!canUseBiometric && !auth.hasBiometric)} />
        </SettingRow>
      </div>
    );
  } else if (pin === null) {
    content = (
      <div className="p-6 flex flex-col items-center gap-4">
        <p className="text-label text-dim">Enter your current PIN</p>
        <PinBoxes
          length={6}
          value={entered}
          onChange={(next) => {
            if (busy) return;
            setEntered(next);
            if (next) setMessage(null);
            if (next.length === 6) setTimeout(() => void checkPin(next), 100);
          }}
          label="Current PIN"
          disabled={busy}
          error={!!(message && !message.ok)}
          autoFocus
        />
      </div>
    );
  } else {
    content = (
      <div className="p-6">
        {task === "pin" && (
          <SetPin
            onDone={async (next) => {
              await auth.changePin(pin, next);
              done("Your PIN is changed on this device.");
            }}
          />
        )}
        {task === "passphrase" && (
          <NewPassphrase
            button="Save passphrase"
            onDone={async (passphrase) => {
              await auth.changePassphrase(pin, passphrase);
              done("Your passphrase is changed. The old one no longer works.");
            }}
          />
        )}
        {task === "code" && (
          <RecoveryCode
            code={code}
            button="Use this code"
            onDone={async () => {
              await auth.changeRecoveryCode(pin, code);
              done("Your new recovery code is active. Throw the old one away.");
            }}
          />
        )}
      </div>
    );
  }

  return (
    <Dialog side label={title} onClose={task ? back : onClose} closeOnBackdrop={false}>
      <DialogHeader title={title} onClose={onClose} onBack={task ? back : undefined} />
      <div className="overflow-y-auto">
      {pin !== null && (task === "pin" || task === "code") && (
        <SceneBanner object={task === "pin" ? "lantern" : "ring"} />
      )}
      {message && (
        <p role="status" className={`mx-4 mt-4 p-3 rounded-control text-label ${message.ok ? "bg-okbg text-ok" : "bg-fixbg text-fix"}`}>
          {message.text}
        </p>
      )}
      {content}
      </div>
    </Dialog>
  );
};
