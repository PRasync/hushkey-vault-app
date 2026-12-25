import React, { useState } from "react";
import { Eye, EyeOff, Loader2, ScanFace } from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { BiometricCancelledError } from "../services/biometric";
import { WrongSecretError } from "../services/vaultKey";
import { SoundService } from "../services/soundService";
import { AuthCard, buttonClass, inputClass, labelClass, linkClass } from "../components/auth/AuthCard";
import { IconButton } from "../components/ui/IconButton";
import { PassphraseInput } from "../components/auth/PassphraseInput";
import { PinPad } from "../components/auth/PinPad";

type AuthMode = "signin" | "signup";

// ── Email/Password Screen ─────────────────────────────────────────────────────
interface EmailScreenProps {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
}

const EmailScreen: React.FC<EmailScreenProps> = ({ mode, onModeChange }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { signIn, signUp } = useAuthStore();

  const switchMode = (next: AuthMode) => {
    onModeChange(next);
    setError("");
    setInfo("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setIsLoading(true);
    try {
      if (mode === "signup") {
        const result = await signUp(email, password);
        if (result.requiresConfirmation) {
          setInfo("Almost done. Open the link in the email we sent you, then sign in here.");
        }
      } else {
        await signIn(email, password);
      }
    } catch (err: any) {
      setError(err.message || "That did not work. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Tab switcher */}
      <div className="flex gap-1 rounded-lg bg-gray-950/70 p-1">
        <button
          type="button"
          aria-pressed={mode === "signin"}
          onClick={() => switchMode("signin")}
          className={`tap flex-1 min-h-[36px] rounded-lg text-sm font-medium transition-colors ${mode === "signin"
              ? "bg-primary-600 text-white"
              : "text-gray-300 hover:text-white"
            }`}
        >
          Sign in
        </button>
        <button
          type="button"
          aria-pressed={mode === "signup"}
          onClick={() => switchMode("signup")}
          className={`tap flex-1 min-h-[36px] rounded-lg text-sm font-medium transition-colors ${mode === "signup"
              ? "bg-primary-600 text-white"
              : "text-gray-300 hover:text-white"
            }`}
        >
          New account
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="email" className={labelClass}>Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            required
            disabled={isLoading}
          />
        </div>
        <div>
          <label htmlFor="password" className={labelClass}>Password</label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${inputClass} pr-12`}
              required
              disabled={isLoading}
            />
            <IconButton
              label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-1 top-1/2 -translate-y-1/2"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </IconButton>
          </div>
          {mode === "signup" && (
            <p className="mt-1.5 text-sm text-gray-400">For signing in only. Your vault gets its own passphrase in the next step.</p>
          )}
        </div>

        {info && <p role="status" className="rounded-xl bg-emerald-900/40 p-3 text-sm text-emerald-200">{info}</p>}
        {error && <p role="alert" className="text-red-400 text-sm text-center">{error}</p>}

        <button
          type="submit"
          disabled={isLoading}
          className={buttonClass}
        >
          {isLoading && <Loader2 size={18} className="animate-spin" />}
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>
    </div>
  );
};

// ── PIN Unlock Screen ─────────────────────────────────────────────────────────
const PinUnlockScreen: React.FC<{ onForgot?: () => void }> = ({ onForgot }) => {
  const { hasPin, hasBiometric, unlockWithPin, unlockWithBiometrics } = useAuthStore();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const unlock = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err: any) {
      if (err instanceof WrongSecretError) SoundService.playVaultError();
      if (!(err instanceof BiometricCancelledError)) setError(err.message);
      setPin("");
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <p role="status" className={`min-h-6 text-center ${error ? "text-red-400" : "text-gray-300"}`}>
        {error || "Enter your PIN"}
      </p>
      <PinPad
        pin={pin}
        onChange={(next) => { setPin(next); if (next) setError(""); }}
        onComplete={(entered) => unlock(() => unlockWithPin(entered))}
        busy={busy}
        error={!!error}
        extra={
          hasBiometric && (
            <button
              type="button"
              onClick={() => unlock(unlockWithBiometrics)}
              disabled={busy}
              aria-label="Unlock with biometrics"
              className="w-16 h-16 rounded-full bg-primary-600/20 hover:bg-primary-600/30 border border-primary-500/30 text-primary-400 transition active:scale-95 mx-auto disabled:opacity-50"
            >
              <ScanFace size={22} className="mx-auto" />
            </button>
          )
        }
      />
      {hasPin && onForgot && (
        <button className={linkClass} onClick={onForgot}>Forgot your PIN?</button>
      )}
    </div>
  );
};

// ── Passphrase and Recovery Code Screen ───────────────────────────────────────
const PassphraseScreen: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { unlockWithPassphrase, unlockWithRecoveryCode } = useAuthStore();
  const [useCode, setUseCode] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await (useCode ? unlockWithRecoveryCode(text) : unlockWithPassphrase(text));
    } catch (err: any) {
      if (err instanceof WrongSecretError) SoundService.playVaultError();
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-sm text-gray-400 text-center">
        {useCode
          ? "Enter your recovery code. You then choose a new passphrase."
          : "Enter your passphrase once. You then set a PIN for this device."}
      </p>
      {useCode ? (
        <input
          key="code"
          type="text"
          value={text}
          onChange={(e) => { setText(e.target.value); setError(""); }}
          placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
          aria-label="Recovery code"
          className={`${inputClass} font-mono text-sm uppercase`}
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={busy}
        />
      ) : (
        <PassphraseInput
          key="passphrase"
          value={text}
          onChange={(value) => { setText(value); setError(""); }}
          placeholder="Passphrase"
          autoFocus
          wordHelp
          disabled={busy}
        />
      )}
      {error && <p role="alert" className="text-red-400 text-sm text-center">{error}</p>}
      <button type="submit" disabled={busy || !text.trim()} className={buttonClass}>
        {busy && <Loader2 size={18} className="animate-spin" />} Unlock
      </button>
      <button
        type="button"
        className={linkClass}
        onClick={() => { setUseCode(!useCode); setText(""); setError(""); }}
      >
        {useCode ? "Use passphrase instead" : "Forgot your passphrase?"}
      </button>
      {onBack && (
        <button type="button" className={linkClass} onClick={onBack}>Back to PIN</button>
      )}
    </form>
  );
};

// ── The server did not say which account this is ──────────────────────────────
const RetryScreen: React.FC = () => {
  const { loadAccount } = useAuthStore();
  const [error, setError] = useState("Cannot reach the server.");
  const [busy, setBusy] = useState(false);

  const retry = async () => {
    setBusy(true);
    try {
      await loadAccount();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 text-center">
      <p className="text-gray-300">{error}</p>
      <p className="text-sm text-gray-400">
        Your data is safe. This device needs the internet for its first unlock.
      </p>
      <button className={buttonClass} disabled={busy} onClick={retry}>
        {busy && <Loader2 size={18} className="animate-spin" />} Try again
      </button>
    </div>
  );
};

// ── LoginV2 ───────────────────────────────────────────────────────────────────
const LoginV2: React.FC = () => {
  const { user, hasPin, account } = useAuthStore();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [forgotPin, setForgotPin] = useState(false);

  if (!user) {
    return (
      <AuthCard subtitle={mode === "signin" ? "Sign in to your vault" : "Create your HushKey account"}>
        <EmailScreen mode={mode} onModeChange={setMode} />
      </AuthCard>
    );
  }

  let screen: React.ReactNode;
  if (account === "legacy") screen = <PinUnlockScreen />;
  else if (hasPin && !forgotPin) screen = <PinUnlockScreen onForgot={() => setForgotPin(true)} />;
  else if (account === "unknown" && !hasPin) screen = <RetryScreen />;
  else screen = <PassphraseScreen onBack={hasPin ? () => setForgotPin(false) : undefined} />;

  return (
    <AuthCard subtitle={`Welcome back, ${user.email}`} showSignOut>
      {screen}
    </AuthCard>
  );
};

export default LoginV2;
