import React, { useEffect, useState } from "react";
import { ChevronRight, KeyRound, LifeBuoy, Lock, ScanFace, X } from "lucide-react";
import { BiometricCancelledError, BiometricService } from "../services/biometric";
import { newRecoveryCode } from "../services/vaultKey";
import { useAuthStore } from "../stores/auth";
import { buttonClass } from "./auth/AuthCard";
import { NewPassphrase } from "./auth/NewPassphrase";
import { PinPad } from "./auth/PinPad";
import { RecoveryCode } from "./auth/RecoveryCode";
import { SetPin } from "./auth/SetPin";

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

  const row = (icon: React.ReactNode, title: string, text: string, onClick: () => void) => (
    <button
      onClick={onClick}
      className="w-full p-4 flex items-center gap-3 text-left hover:bg-gray-800/50 transition-colors"
    >
      <span className="p-2 bg-gray-800 rounded-lg text-gray-400">{icon}</span>
      <span className="flex-1">
        <span className="text-gray-200 font-medium block">{title}</span>
        <span className="text-xs text-gray-500 block">{text}</span>
      </span>
      <ChevronRight size={18} className="text-gray-600" />
    </button>
  );

  let content: React.ReactNode;
  if (!task) {
    content = auth.account === "legacy" ? (
      <div className="flex flex-col gap-4 p-6">
        <p className="text-gray-300 text-sm">
          Your vault still depends on the PIN alone. Set a passphrase and a recovery code to
          protect it better. You can change your PIN after that.
        </p>
        <button className={buttonClass} onClick={auth.startUpgrade}>
          Set passphrase and recovery code
        </button>
      </div>
    ) : (
      <div className="divide-y divide-gray-800">
        {row(<Lock size={18} />, "Change PIN", "For this device only", () => start("pin"))}
        {row(<KeyRound size={18} />, "Change passphrase", "Needed on each new device", () => start("passphrase"))}
        {row(<LifeBuoy size={18} />, "New recovery code", "The old code stops working", () => start("code"))}
      </div>
    );
  } else if (pin === null) {
    content = (
      <div className="p-6 flex flex-col items-center gap-4">
        <p className="text-sm text-gray-400">Enter your current PIN</p>
        <PinPad pin={entered} onChange={setEntered} onComplete={checkPin} busy={busy} />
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-gray-800">
          <h3 className="text-lg font-bold text-white">{task ? TITLES[task] : "Unlock methods"}</h3>
          <button
            onClick={task ? () => { setTask(null); setMessage(null); } : onClose}
            aria-label={task ? "Back" : "Close"}
            className="p-2 text-gray-400 hover:text-white rounded-lg"
          >
            <X size={20} />
          </button>
        </div>
        {message && (
          <p className={`mx-4 mt-4 p-3 rounded-lg text-sm ${message.ok ? "bg-emerald-900/40 text-emerald-200" : "bg-red-900/40 text-red-200"}`}>
            {message.text}
          </p>
        )}
        {content}
        {!task && (
          <div className="p-4 border-t border-gray-800 flex items-center gap-3">
            <span className="p-2 bg-gray-800 rounded-lg text-gray-400"><ScanFace size={18} /></span>
            <span className="flex-1">
              <span className="text-gray-200 font-medium block">Biometrics</span>
              <span className="text-xs text-gray-500 block">
                {canUseBiometric || auth.hasBiometric
                  ? "Fingerprint or face, on this device only"
                  : "Not available on this device or browser"}
              </span>
            </span>
            <button
              onClick={toggleBiometric}
              disabled={busy || (!canUseBiometric && !auth.hasBiometric)}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm font-medium border border-gray-700 disabled:opacity-50"
            >
              {auth.hasBiometric ? "Turn off" : "Turn on"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
