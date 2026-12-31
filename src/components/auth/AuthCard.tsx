import React from "react";
import { LogOut } from "lucide-react";
import { signOutWithWarning } from "../../utils/signOut";
import { Logo } from "../ui/Logo";
import { cardClass } from "../ui/styles";

export const linkClass = "tap self-center text-label text-dim hover:text-ink transition-colors";

interface AuthCardProps {
  subtitle: string;
  children: React.ReactNode;
  showSignOut?: boolean;
  /** "lock" renders the floating glass card (and bottom sheet on phones) for PinPad */
  variant?: "card" | "lock";
}

/** A deep page with soft, slowly moving light in the accent colour */
export const AuthBackground: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col items-center justify-center p-4 relative overflow-hidden">
    <div aria-hidden="true">
      <span className="glow -top-60 left-1/2 -ml-[34rem] w-[50rem] h-[44rem] [--strength:0.55]" />
      <span className="glow top-1/4 left-1/2 -ml-24 w-[44rem] h-[42rem] [--strength:0.4] [animation-delay:-6s] [animation-duration:22s]" />
      <span className="glow -bottom-72 left-1/2 -ml-[30rem] w-[46rem] h-[36rem] [--strength:0.35] [animation-delay:-11s]" />
    </div>
    {children}
  </div>
);

/** The frame around every screen outside the vault */
export const AuthCard: React.FC<AuthCardProps> = ({
  subtitle,
  children,
  showSignOut,
  variant = "card",
}) => {
  if (variant === "lock") {
    return (
      <AuthBackground>
        <div className="relative flex flex-col items-center w-full max-sm:pb-4">
          <div className="hk-lock hk-lit max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-full max-sm:rounded-b-none max-sm:pb-[max(24px,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-center mb-4">
              <div className="w-14 h-14 rounded-card bg-hi shadow-control flex items-center justify-center">
                <Logo className="h-8" />
              </div>
            </div>
            <h1 className="text-item-title text-ink">HushKey</h1>
            <p className="text-label text-glass-dim mt-1 mb-2 [overflow-wrap:anywhere]">{subtitle}</p>
            {children}
            {showSignOut && (
              <button
                onClick={() => signOutWithWarning()}
                className="tap mt-5 mx-auto flex items-center gap-2 text-label text-glass-dim hover:text-ink transition-colors"
              >
                <LogOut size={14} /> Use another account
              </button>
            )}
          </div>
        </div>
      </AuthBackground>
    );
  }

  return (
    <AuthBackground>
      <div className="relative w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          <div className="w-14 h-14 rounded-card bg-hi shadow-control flex items-center justify-center mb-4">
            <Logo className="h-8" />
          </div>
          <h1 className="text-title text-ink">HushKey Vault</h1>
          <p className="text-body text-dim mt-1 text-center [overflow-wrap:anywhere]">{subtitle}</p>
        </div>
        <div className={`${cardClass} p-5 sm:p-6`}>{children}</div>
        {showSignOut && (
          <button
            onClick={() => signOutWithWarning()}
            className="tap mt-6 mx-auto flex items-center gap-2 text-label text-dim hover:text-ink transition-colors"
          >
            <LogOut size={14} /> Use another account
          </button>
        )}
      </div>
    </AuthBackground>
  );
};

/** Icon, title and text at the top of a step */
export const StepHeader: React.FC<{
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
}> = ({ icon, title, children }) => (
  <div className="text-center">
    <div className="w-12 h-12 rounded-control bg-hi shadow-control text-acc flex items-center justify-center mx-auto mb-4">
      {icon}
    </div>
    <h2 className="text-window-title text-ink">{title}</h2>
    {children && <div className="text-body text-dim mt-1.5">{children}</div>}
  </div>
);
