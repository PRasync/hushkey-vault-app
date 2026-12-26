import React, { useEffect, useState } from "react";
import DatabaseService from "../services/database";
import EncryptionService from "../services/encryption";
import { storageService } from "../services/storage";
import { useAuthStore } from "../stores/auth";
import { toast, toastError } from "../stores/feedback";
import { supabase } from "../supabaseClient";
import { Button } from "./ui/Button";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { SettingRow } from "./ui/SettingRow";
import { cardClass, inputClass, labelClass } from "./ui/styles";

const Field: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string }> = ({
  id, label, error, ...props
}) => (
  <div>
    <label htmlFor={id} className={labelClass}>{label}</label>
    <input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} className={inputClass} {...props} />
    {error && <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs text-red-400">{error}</p>}
  </div>
);

const formClass = "p-5 space-y-5 overflow-y-auto";

const PasswordStep: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const email = useAuthStore((state) => state.user?.email ?? "");
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<{ current?: string; password?: string; again?: string }>({});
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!current) return setError({ current: "Enter your current password" });
    if (password.length < 8) return setError({ password: "Use at least 8 characters" });
    if (password !== again) return setError({ again: "The two passwords are different" });
    if (password === current) return setError({ password: "Choose a password that is different from the old one" });
    setError({});
    setBusy(true);
    try {
      // An open app alone must not be enough to take over the account
      const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: current });
      if (wrong) {
        setError({
          current: wrong.code === "invalid_credentials" ? "This is not your current password"
            : wrong.code === "over_request_rate_limit" ? "Too many tries. Please wait a few minutes."
            : "This could not be checked. Check your connection and try again.",
        });
        setBusy(false);
        return;
      }
      const { error: problem } = await supabase.auth.updateUser({ password, current_password: current });
      if (problem) throw problem;
      // Someone who knew the old password must not stay signed in
      await supabase.auth.signOut({ scope: "others" });
      toast("Your password is changed");
      onDone();
    } catch (problem: any) {
      setError({ password: problem.message });
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className={formClass}>
      <Field id="current-password" label="Current password" type="password" autoComplete="current-password" autoFocus
        value={current} error={error.current} onChange={(event) => setCurrent(event.target.value)} />
      <Field id="new-password" label="New password" type="password" autoComplete="new-password"
        value={password} error={error.password} onChange={(event) => setPassword(event.target.value)} />
      <Field id="confirm-password" label="Repeat password" type="password" autoComplete="new-password"
        value={again} error={error.again} onChange={(event) => setAgain(event.target.value)} />
      <Button type="submit" variant="primary" busy={busy} className="w-full">Save password</Button>
    </form>
  );
};

/** Nothing can be brought back, so a sentence must be typed first */
const DeleteStep: React.FC<{
  text: string;
  phrase: string;
  button: string;
  onDelete: () => Promise<void>;
}> = ({ text, phrase, button, onDelete }) => {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);

  const remove = async (event: React.FormEvent) => {
    event.preventDefault();
    if (typed !== phrase) return;
    setBusy(true);
    try {
      await onDelete();
    } catch (error) {
      console.error(button, error);
      toastError("Nothing was deleted, or not everything. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={remove} noValidate className={formClass}>
      <p className="text-gray-200">{text} <strong className="text-red-300">Nobody can bring it back.</strong></p>
      <Field id="delete-phrase" label={`Type ${phrase}`} autoComplete="off" autoFocus
        value={typed} onChange={(event) => setTyped(event.target.value)} />
      <Button type="submit" variant="danger" busy={busy} disabled={typed !== phrase} className="w-full">{button}</Button>
    </form>
  );
};

async function deleteData() {
  await DatabaseService.clearAllUserData(useAuthStore.getState().user!.id);
  storageService.clearDataOnly();
  await storageService.clearIndexedDB();
  await supabase.auth.signOut();
  localStorage.clear();
  window.location.href = "/";
}

async function deleteAccount() {
  await DatabaseService.deleteUserAccount(useAuthStore.getState().user!.id);
  await useAuthStore.getState().signOut();
  window.location.href = "/";
}

type Step = "profile" | "password" | "data" | "account";
const TITLES: Record<Step, string> = {
  profile: "Your profile",
  password: "Change sign-in password",
  data: "Delete all data",
  account: "Delete account",
};

/** Your name, email and password. Each task is a step in the same panel. */
export const ProfilePanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { user, masterKey, updateUserProfile } = useAuthStore();
  const [step, setStep] = useState<Step>("profile");
  const [name, setName] = useState(user?.name ?? "");
  /** null until it is read, so that saving never empties it by accident */
  const [recoveryEmail, setRecoveryEmail] = useState<string | null>(null);
  const [emailError, setEmailError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || !masterKey) return;
    const load = async () => {
      const text = (await DatabaseService.getUserProfile(user.id))?.recovery_email_encrypted;
      setRecoveryEmail(text ? await EncryptionService.decrypt(text, masterKey) : "");
    };
    load().catch((error) => console.error("Recovery email:", error));
  }, [user?.id]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !masterKey) return;
    if (recoveryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) {
      setEmailError("This does not look like an email address");
      return;
    }
    setBusy(true);
    try {
      await DatabaseService.updateUserProfileName(user.id, name, masterKey);
      if (recoveryEmail !== null) {
        const { error } = await supabase
          .from("user_profiles")
          .update({
            recovery_email_encrypted: recoveryEmail ? await EncryptionService.encrypt(recoveryEmail, masterKey) : null,
            updated_at: new Date().toISOString(),
          })
          .eq("user_id", user.id);
        if (error) throw error;
      }
      updateUserProfile({ name });
      toast("Profile saved");
      onClose();
    } catch (error) {
      console.error("Save profile:", error);
      toastError("Your profile was not saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  const back = () => setStep("profile");
  return (
    <Dialog side label={TITLES[step]} onClose={step === "profile" ? onClose : back} closeOnBackdrop={false}>
      <DialogHeader title={TITLES[step]} onClose={onClose} onBack={step === "profile" ? undefined : back} />
      {step === "profile" && (
        <form onSubmit={save} noValidate className={formClass}>
          <Field id="display-name" label="Name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
          <Field id="email-read-only" label="Email" value={user?.email ?? ""} disabled />
          <Field id="recovery-email" label="Recovery email" type="email" value={recoveryEmail ?? ""} disabled={recoveryEmail === null}
            error={emailError} onChange={(event) => { setRecoveryEmail(event.target.value); setEmailError(""); }} />
          <Button type="submit" variant="primary" busy={busy} className="w-full">Save profile</Button>
          <div className={`${cardClass} !bg-gray-950 divide-y divide-gray-800 overflow-hidden`}>
            <SettingRow title="Change sign-in password" onOpen={() => setStep("password")} />
            <SettingRow title="Delete all data" onOpen={() => setStep("data")} danger />
            <SettingRow title="Delete account" onOpen={() => setStep("account")} danger />
          </div>
        </form>
      )}
      {step === "password" && <PasswordStep onDone={back} />}
      {step === "data" && (
        <DeleteStep key="data" phrase="YES, DELETE" button="Delete all data" onDelete={deleteData}
          text="All vaults, items, files and settings will be gone. Your account stays, but it is empty." />
      )}
      {step === "account" && (
        <DeleteStep key="account" phrase="DELETE MY ACCOUNT" button="Delete account" onDelete={deleteAccount}
          text="Your account and everything in it will be gone, on all your devices." />
      )}
    </Dialog>
  );
};
