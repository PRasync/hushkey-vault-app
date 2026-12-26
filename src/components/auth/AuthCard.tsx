import React from "react";
import { LogOut } from "lucide-react";
import { signOutWithWarning } from "../../utils/signOut";

export const linkClass = "tap self-center text-gray-300 hover:text-white transition-colors";

interface AuthCardProps {
  subtitle: string;
  children: React.ReactNode;
  showSignOut?: boolean;
}

/** A deep page with soft, slowly moving light in the accent colour */
export const AuthBackground: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div className="min-h-[100dvh] bg-gray-950 flex flex-col items-center justify-center p-4 relative overflow-hidden">
    <div aria-hidden="true">
      <span className="glow -top-60 left-1/2 -ml-[34rem] w-[50rem] h-[44rem] [--strength:0.55]" />
      <span className="glow top-1/4 left-1/2 -ml-24 w-[44rem] h-[42rem] [--strength:0.4] [animation-delay:-6s] [animation-duration:22s]" />
      <span className="glow -bottom-72 left-1/2 -ml-[30rem] w-[46rem] h-[36rem] [--strength:0.35] [animation-delay:-11s]" />
    </div>
    {children}
  </div>
);

/** The frame around every screen outside the vault */
export const AuthCard: React.FC<AuthCardProps> = ({ subtitle, children, showSignOut }) => (
  <AuthBackground>
    <div className="relative w-full max-w-sm">
      <div className="flex flex-col items-center mb-6">
        <div className="w-16 h-16 bg-gradient-to-br from-primary-500 to-primary-700 rounded-2xl flex items-center justify-center shadow-xl shadow-primary-900/60 mb-4">
          <img src="/hushkey-icon.png" alt="" width={48} height={48} />
        </div>
        <h1 className="text-2xl font-bold text-white">HushKey Vault</h1>
        <p className="text-gray-300 mt-1 text-center [overflow-wrap:anywhere]">{subtitle}</p>
      </div>
      <div className="bg-gray-900/70 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 shadow-2xl shadow-black/40">{children}</div>
      {showSignOut && (
        <button
          onClick={() => signOutWithWarning()}
          className="tap mt-6 mx-auto flex items-center gap-2 text-gray-300 hover:text-white transition-colors"
        >
          <LogOut size={14} /> Use another account
        </button>
      )}
    </div>
  </AuthBackground>
);

/** Icon, title and text at the top of a step */
export const StepHeader: React.FC<{
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
}> = ({ icon, title, children }) => (
  <div className="text-center">
    <div className="w-14 h-14 bg-primary-600/20 text-primary-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
      {icon}
    </div>
    <h2 className="text-lg font-bold text-white">{title}</h2>
    {children && <div className="text-gray-300 mt-1">{children}</div>}
  </div>
);
