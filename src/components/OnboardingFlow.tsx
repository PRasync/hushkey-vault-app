import React, { useState } from "react";
import { User } from "lucide-react";
import { useAuthStore } from "../stores/auth";
import { AuthCard, StepHeader } from "./auth/AuthCard";
import { PassphraseAndCode } from "./auth/ProtectVault";
import { Button } from "./ui/Button";
import { inputClass } from "./ui/styles";

/**
 * Setup of a new account: name, passphrase, recovery code. The vault is saved
 * at the end of this. DeviceSetup then asks for the PIN.
 */
const OnboardingFlow: React.FC = () => {
  const { createVault } = useAuthStore();
  const [name, setName] = useState("");
  const [named, setNamed] = useState(false);

  return (
    <AuthCard subtitle="Let's set up your vault" showSignOut>
      {named ? (
        <PassphraseAndCode
          onDone={(passphrase, code) => createVault(name.trim(), passphrase, code)}
          button="Create my vault"
        />
      ) : (
        <form
          className="flex flex-col gap-6"
          onSubmit={(event) => { event.preventDefault(); setNamed(true); }}
        >
          <StepHeader icon={<User size={28} />} title="What should we call you?">
            This name is stored encrypted in your vault.
          </StepHeader>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Your name"
            autoComplete="name"
            maxLength={100}
            className={inputClass}
            autoFocus
          />
          <Button variant="primary" large className="w-full" type="submit" disabled={!name.trim()}>
            Continue
          </Button>
        </form>
      )}
    </AuthCard>
  );
};

export default OnboardingFlow;
