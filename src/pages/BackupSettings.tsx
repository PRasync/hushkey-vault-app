import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useBackupStore } from "../stores/backupStore";
import BackupService, { BackupHealth } from "../services/backupService";
import {
  Download,
  Upload,
  FileText,
  Archive,
  Shield,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Database,
} from "lucide-react";
import { checkPassphrase } from "../services/vaultKey";
import BackupOptionCard from "../components/BackupOptionCard";
import { Dialog } from "../components/ui/Dialog";
import { CardsSkeleton } from "../components/ui/Skeleton";
import { PageHeader } from "../components/ui/PageHeader";

const BackupSettings: React.FC = () => {
  const navigate = useNavigate();
  const { isBackingUp, progress, createBackup } = useBackupStore();

  const [activeTab, setActiveTab] = useState<"backup" | "import">("backup");

  const [selectedFormat, setSelectedFormat] = useState<"hkb" | "zip">(
    "hkb"
  );

  // New state for Import/Export tab export format
  const [exportFormat, setExportFormat] = useState<"raw_csv" | "raw_zip">(
    "raw_csv"
  );

  const [zipPassword, setZipPassword] = useState("");
  const [hkbPin, setHkbPin] = useState("");
  const [alert, setAlert] = useState<{
    type: "success" | "error" | "warning";
    message: string;
  } | null>(null);
  const [health, setHealth] = useState<BackupHealth | null>(null);
  const [healthFailed, setHealthFailed] = useState(false);
  const [lastBackup, setLastBackup] = useState<Date | null>(null);

  useEffect(() => {
    loadInfo();
  }, []);

  const loadInfo = async () => {
    try {
      const h = await BackupService.getBackupHealth();
      setHealth(h);
      const last = await BackupService.getLastBackupDate();
      setLastBackup(last);
    } catch (e) {
      console.error("Failed to load backup health", e);
      setHealthFailed(true);
    }
  };

  /* State for Security Confirmation Modal */
  const [showSecurityWarning, setShowSecurityWarning] = useState(false);
  const [pendingBackupArgs, setPendingBackupArgs] = useState<{
    isRaw: boolean;
  } | null>(null);

  const handleBackup = async (isRaw: boolean) => {
    setAlert(null);
    const formatToUse = isRaw ? exportFormat : selectedFormat;

    // Check for unencrypted formats
    if (formatToUse === "raw_csv" || formatToUse === "raw_zip") {
      setPendingBackupArgs({ isRaw });
      setShowSecurityWarning(true);
      return;
    }

    // If secure, proceed directly
    await executeBackup(isRaw);
  };

  const executeBackup = async (isRaw: boolean) => {
    const formatToUse = isRaw ? exportFormat : selectedFormat;

    if (formatToUse === "zip" && !zipPassword) {
      setAlert({
        type: "error",
        message: "Please enter a password for ZIP backup",
      });
      return;
    }

    if (formatToUse === "hkb" && !hkbPin) {
      setAlert({
        type: "error",
        message: "Please enter a password for the backup",
      });
      return;
    }

    // Anyone who gets the file can try passwords as often as they like
    if (formatToUse === "hkb" || formatToUse === "zip") {
      const problem = checkPassphrase(formatToUse === "hkb" ? hkbPin : zipPassword);
      if (problem) {
        setAlert({ type: "error", message: `Backup password: ${problem}` });
        return;
      }
    }

    try {
      const { blob, missingFiles } = await createBackup({
        format: formatToUse,
        password: formatToUse === "zip" ? zipPassword : undefined,
        pin: formatToUse === "hkb" ? hkbPin : undefined,
      });

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const now = new Date();
      const date = now
        .toISOString()
        .slice(0, 16)
        .replace("T", "-")
        .replace(":", "");

      const ext = formatToUse === "hkb" ? "hkb" : "zip";
      a.download = `hushkey-export-${date}.${ext}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      setAlert(
        missingFiles.length > 0
          ? {
              type: "warning",
              message: `Backup created, but these attachments could not be read: ${missingFiles.join(", ")}`,
            }
          : { type: "success", message: "Your backup is ready. Keep it in a safe place." }
      );
      setZipPassword("");
      setHkbPin("");
      loadInfo();
    } catch (error) {
      setAlert({
        type: "error",
        message: "The backup was not made. " + (error as Error).message,
      });
    }
  };

  const confirmSecurityWarning = async () => {
    if (pendingBackupArgs) {
      setShowSecurityWarning(false);
      await executeBackup(pendingBackupArgs.isRaw);
      setPendingBackupArgs(null);
    }
  };

  const cancelSecurityWarning = () => {
    setShowSecurityWarning(false);
    setPendingBackupArgs(null);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <PageHeader title="Backup and import" backTo="/settings" backLabel="Settings" />

      {alert && (
        <div
          role={alert.type === "success" ? "status" : "alert"}
          className={`p-4 rounded-lg flex items-center gap-3 ${
            alert.type === "error"
              ? "bg-red-900/50 text-red-200 border border-red-800"
              : alert.type === "warning"
              ? "bg-yellow-900/50 text-yellow-200 border border-yellow-800"
              : "bg-emerald-900/50 text-emerald-200 border border-emerald-800"
          }`}
        >
          {alert.type === "error" ? (
            <XCircle size={20} />
          ) : alert.type === "warning" ? (
            <AlertTriangle size={20} />
          ) : (
            <CheckCircle size={20} />
          )}
          <span>{alert.message}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-gray-800">
        <button
          aria-pressed={activeTab === "backup"}
          onClick={() => setActiveTab("backup")}
          className={`tap min-h-[36px] px-4 font-medium text-sm transition-colors relative ${
            activeTab === "backup"
              ? "text-primary-300"
              : "text-gray-400 hover:text-white"
          }`}
        >
          Backup
          {activeTab === "backup" && (
            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-primary-500" />
          )}
        </button>
        <button
          aria-pressed={activeTab === "import"}
          onClick={() => setActiveTab("import")}
          className={`tap min-h-[36px] px-4 font-medium text-sm transition-colors relative ${
            activeTab === "import"
              ? "text-primary-300"
              : "text-gray-400 hover:text-white"
          }`}
        >
          Import and export
          {activeTab === "import" && (
            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-primary-500" />
          )}
        </button>
      </div>

      {activeTab === "backup" ? (
        <div className="space-y-6 animate-fade-in">
          {/* Health Card */}
          {!health && !healthFailed && <CardsSkeleton cards={1} className="grid" height="h-28" />}
          {health && (
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="flex items-start justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-white">
                      Backup status
                    </h2>
                    <span
                      className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                        health.status === "healthy"
                          ? "bg-emerald-500/20 text-emerald-400"
                          : health.status === "warning"
                          ? "bg-yellow-500/20 text-yellow-400"
                          : "bg-red-500/20 text-red-400"
                      }`}
                    >
                      {{ healthy: "Up to date", warning: "Getting old", critical: "Too old", never: "No backup" }[health.status]}
                    </span>
                  </div>
                  <p className="text-gray-400 text-sm">
                    {health.recommendation}
                  </p>
                  <div className="flex gap-4 text-xs text-gray-400 mt-2">
                    <span>
                      Last backup:{" "}
                      {lastBackup ? lastBackup.toLocaleString() : "Never"}
                    </span>
                    <span>Total backups: {health.totalBackups}</span>
                  </div>
                </div>
                <div
                  className={`p-3 rounded-xl ${
                    health.status === "healthy"
                      ? "bg-emerald-500/10"
                      : health.status === "warning"
                      ? "bg-yellow-500/10"
                      : "bg-red-500/10"
                  }`}
                >
                  <Shield
                    size={32}
                    className={
                      health.status === "healthy"
                        ? "text-emerald-500"
                        : health.status === "warning"
                        ? "text-yellow-500"
                        : "text-red-500"
                    }
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Create Backup */}
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="mb-4">
                <h2 className="text-xl font-bold text-white">Make a backup</h2>
              </div>

              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-3" role="radiogroup" aria-label="Format">
                  <BackupOptionCard
                    id="hkb"
                    title="HushKey backup"
                    description="Encrypted. Holds vaults, items, categories and attachments."
                    icon={<Shield size={24} />}
                    selected={selectedFormat === "hkb"}
                    onSelect={(id) => setSelectedFormat(id as any)}
                    recommended
                  />
                  <BackupOptionCard
                    id="zip"
                    title="Encrypted ZIP"
                    description="With a password. The same content, and CSV files."
                    icon={<Archive size={24} />}
                    selected={selectedFormat === "zip"}
                    onSelect={(id) => setSelectedFormat(id as any)}
                  />
                </div>

                {selectedFormat === "zip" && (
                  <div className="space-y-2 animate-fade-in">
                    <label htmlFor="archive-password" className="text-sm font-medium text-gray-400">
                      Password for the ZIP
                    </label>
                    <input id="archive-password"
                      type="password"
                      value={zipPassword}
                      onChange={(e) => setZipPassword(e.target.value)}
                      placeholder="At least 12 characters"
                      className="w-full bg-gray-950 border border-gray-700 rounded-lg p-3 text-white focus:border-primary-500 focus:outline-none"
                    />
                  </div>
                )}

                {selectedFormat === "hkb" && (
                  <div className="space-y-2 animate-fade-in">
                    <label htmlFor="set-backup-password" className="text-sm font-medium text-gray-400">
                      Password for the backup
                    </label>
                    <input id="set-backup-password"
                      type="password"
                      value={hkbPin}
                      onChange={(e) => setHkbPin(e.target.value)}
                      placeholder="At least 12 characters"
                      className="w-full bg-gray-950 border border-gray-700 rounded-lg p-3 text-white focus:border-primary-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-400">
                      You need this password to restore the backup. You can use
                      your passphrase.
                    </p>
                  </div>
                )}

                <button
                  onClick={() => handleBackup(false)}
                  disabled={
                    isBackingUp ||
                    (selectedFormat === "zip" && !zipPassword) ||
                    (selectedFormat === "hkb" && !hkbPin)
                  }
                  className={`w-full py-2 rounded-lg font-bold text-white flex items-center justify-center gap-2 transition ${
                    isBackingUp
                      ? "bg-gray-700 cursor-wait"
                      : "bg-primary-600 hover:bg-primary-700"
                  }`}
                >
                  {isBackingUp ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {progress
                        ? `${progress.stage} ${Math.round(progress.progress)}%`
                        : "Working…"}
                    </>
                  ) : (
                    <>
                      <Download size={18} />
                      Download backup
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Restore Section */}
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="mb-4">
                <h2 className="text-xl font-bold text-white">Restore a backup</h2>
              </div>

              <p className="text-gray-400 text-sm mb-8 leading-relaxed">
                Brings back vaults, items, categories and files from a HushKey backup (.hkb) or a ZIP. It adds copies, and never changes what you have. Settings and the trash are not part of it.
              </p>

              <button
                // Navigate to import page primarily now, as we unified flow
                onClick={() => navigate("/import")}
                className="w-full py-2 bg-gray-800 hover:bg-gray-700 text-white font-bold rounded-lg transition border border-gray-700 flex items-center justify-center gap-2"
              >
                <Upload size={18} />
                Choose a backup file
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6 animate-fade-in">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Import Section */}
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="mb-4">
                <h2 className="text-xl font-bold text-white">Import</h2>
              </div>

              <p className="text-gray-400 text-sm mb-6 leading-relaxed">
                Take over items from a HushKey export, as CSV or ZIP. You choose the items before anything is added.
              </p>

              <button
                onClick={() => navigate("/import")}
                className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white font-bold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <Upload size={18} />
                Choose a file
              </button>
            </div>

            {/* Export Section */}
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="mb-4">
                <h2 className="text-xl font-bold text-white">Export without protection</h2>
              </div>

              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-3" role="radiogroup" aria-label="Format">
                  <BackupOptionCard
                    id="raw_csv"
                    title="CSV files"
                    description="Vaults, items and categories, for a spreadsheet or another app."
                    icon={<Database size={24} />}
                    selected={exportFormat === "raw_csv"}
                    onSelect={(id) => setExportFormat(id as any)}
                    warning
                  />
                  <BackupOptionCard
                    id="raw_zip"
                    title="Everything"
                    description="All data and all files in one ZIP."
                    icon={<FileText size={24} />}
                    selected={exportFormat === "raw_zip"}
                    onSelect={(id) => setExportFormat(id as any)}
                    warning
                  />
                </div>

                <button
                  onClick={() => handleBackup(true)}
                  disabled={isBackingUp}
                  className={`w-full py-2 rounded-lg font-bold text-white flex items-center justify-center gap-2 transition ${
                    isBackingUp
                      ? "bg-gray-700 cursor-wait"
                      : "bg-gray-800 hover:bg-gray-750 border border-gray-700"
                  }`}
                >
                  {isBackingUp ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {progress
                        ? `${progress.stage} ${Math.round(progress.progress)}%`
                        : "Working…"}
                    </>
                  ) : (
                    <>
                      <Download size={18} />
                      Export
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Security Warning Modal */}
      {showSecurityWarning && (
        <Dialog label="Export without protection?" onClose={cancelSecurityWarning} className="border-red-900/50 max-w-md p-6">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 bg-red-900/20 text-red-500 rounded-full flex items-center justify-center">
              <AlertTriangle size={32} />
            </div>
            <h3 className="text-xl font-bold text-white">
              Export without protection?
            </h3>
            <p className="text-gray-300">
              Everyone who gets this file can read all your passwords. Delete it as soon as you have used it.
            </p>
            <div className="flex gap-3 w-full mt-4">
              <button
                onClick={cancelSecurityWarning}
                className="flex-1 py-2 bg-gray-800 text-white font-bold rounded-lg hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmSecurityWarning}
                className="flex-1 py-2 bg-red-600 text-white font-bold rounded-lg hover:bg-red-500 transition-colors"
              >
                Continue
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default BackupSettings;
