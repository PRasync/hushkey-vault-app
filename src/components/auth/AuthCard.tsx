import React from "react";
import { LogOut } from "lucide-react";
import { signOutWithWarning } from "../../utils/signOut";

export const buttonClass =
  "w-full min-h-[48px] bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2";
export const secondaryButtonClass =
  "w-full min-h-[48px] border border-gray-700 hover:border-gray-500 text-gray-200 hover:text-white rounded-xl font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2";
export const inputClass =
  "w-full px-4 py-3 rounded-xl bg-gray-950 text-white placeholder-gray-400 border border-gray-700 focus:border-primary-500 focus:outline-none";
export const labelClass = "block mb-1.5 text-sm font-medium text-gray-200";
export const linkClass = "tap self-center text-sm text-gray-300 hover:text-white transition-colors";

interface AuthCardProps {
  subtitle: string;
  children: React.ReactNode;
  showSignOut?: boolean;
}

/** The frame around every screen outside the vault */
export const AuthCard: React.FC<AuthCardProps> = ({ subtitle, children, showSignOut }) => (
  <div className="min-h-[100dvh] bg-gray-950 flex flex-col items-center justify-center p-4">
    <div className="w-full max-w-sm">
      <div className="flex flex-col items-center mb-8">
        <div className="w-16 h-16 bg-primary-600 rounded-2xl flex items-center justify-center mb-4">
          <img src="/hushkey-icon.png" alt="" width={48} height={48} />
        </div>
        <h1 className="text-3xl font-bold text-white">HushKey Vault</h1>
        <p className="text-gray-300 mt-1 text-center [overflow-wrap:anywhere]">{subtitle}</p>
      </div>
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 sm:p-6">{children}</div>
      {showSignOut && (
        <button
          onClick={() => signOutWithWarning()}
          className="tap mt-6 mx-auto flex items-center gap-2 text-sm text-gray-300 hover:text-white transition-colors"
        >
          <LogOut size={14} /> Use another account
        </button>
      )}
    </div>
  </div>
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
    <h2 className="text-xl font-bold text-white">{title}</h2>
    {children && <div className="text-gray-300 text-sm mt-1">{children}</div>}
  </div>
);
