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
import { Skeleton } from "../components/ui/Skeleton";
import { PageHeader } from "../components/ui/PageHeader";
import { Button } from "../components/ui/Button";
import { Tabs } from "../components/ui/Tabs";
import ConfirmationModal from "../components/ConfirmationModal";
import { cardClass, inputClass, labelClass } from "../components/ui/styles";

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
        message: "Choose a password for the ZIP",
      });
      return;
    }

    if (formatToUse === "hkb" && !hkbPin) {
      setAlert({
        type: "error",
        message: "Choose a password for the backup",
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

      <Tabs label="Backup and import" value={activeTab} onChange={setActiveTab}
        tabs={[{ value: "backup", label: "Backup" }, { value: "import", label: "Import and export" }]} />

      {activeTab === "backup" ? (
        <div className="space-y-6 animate-fade-in">
          {/* Health Card */}
          {!health && !healthFailed && <Skeleton rows={1} />}
          {health && (
            <div className={`${cardClass} p-5`}>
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
                  <p className="text-gray-400 text-xs">
                    {health.recommendation}
                  </p>
                  <div className="flex gap-4 text-xs text-gray-400 mt-2">
                    <span>
                      Last backup:{" "}
                      {lastBackup ? lastBackup.toLocaleString() : "Never"}
                    </span>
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
            <div className={`${cardClass} p-5`}>
              <div className="mb-4">
                <h2 className="text-lg font-bold text-white">Make a backup</h2>
              </div>

              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-3" role="radiogroup" aria-label="Format">
                  <BackupOptionCard
                    id="hkb"
                    title="HushKey backup"
                    description="Encrypted, with all your files."
                    icon={<Shield size={20} />}
                    selected={selectedFormat === "hkb"}
                    onSelect={(id) => setSelectedFormat(id as any)}
                    recommended
                  />
                  <BackupOptionCard
                    id="zip"
                    title="Encrypted ZIP"
                    description="With a password, plus CSV files."
                    icon={<Archive size={20} />}
                    selected={selectedFormat === "zip"}
                    onSelect={(id) => setSelectedFormat(id as any)}
                  />
                </div>

                {selectedFormat === "zip" && (
                  <div className="space-y-2 animate-fade-in">
                    <label htmlFor="archive-password" className={labelClass}>
                      Password for the ZIP
                    </label>
                    <input id="archive-password"
                      type="password"
                      value={zipPassword}
                      onChange={(e) => setZipPassword(e.target.value)}
                      placeholder="At least 12 characters"
                      className={inputClass}
                    />
                  </div>
                )}

                {selectedFormat === "hkb" && (
                  <div className="space-y-2 animate-fade-in">
                    <label htmlFor="set-backup-password" className={labelClass}>
                      Password for the backup
                    </label>
                    <input id="set-backup-password"
                      type="password"
                      value={hkbPin}
                      onChange={(e) => setHkbPin(e.target.value)}
                      placeholder="At least 12 characters"
                      className={inputClass}
                    />
                    <p className="text-xs text-gray-400">You need it to restore the backup.</p>
                  </div>
                )}

                <Button variant="primary" busy={isBackingUp} className="w-full"
                  onClick={() => handleBackup(false)}
                  disabled={selectedFormat === "zip" ? !zipPassword : !hkbPin}>
                  {!isBackingUp ? <><Download size={16} /> Download backup</> : progress ? `${progress.stage} ${Math.round(progress.progress)}%` : "Working"}
                </Button>
              </div>
            </div>

            {/* Restore Section */}
            <div className={`${cardClass} p-5`}>
              <div className="mb-4">
                <h2 className="text-lg font-bold text-white">Restore a backup</h2>
              </div>

              <p className="mb-6 text-gray-300">Adds copies. It never changes what you have.</p>

              <Button className="w-full"
                // Navigate to import page primarily now, as we unified flow
                onClick={() => navigate("/import")}>
                <Upload size={18} />
                Choose a backup file
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6 animate-fade-in">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Import Section */}
            <div className={`${cardClass} p-5`}>
              <div className="mb-4">
                <h2 className="text-lg font-bold text-white">Import</h2>
              </div>

              <p className="mb-6 text-gray-300">From a HushKey file. You choose the items first.</p>

              <Button variant="primary" className="w-full"
                onClick={() => navigate("/import")}>
                <Upload size={18} />
                Choose a file
              </Button>
            </div>

            {/* Export Section */}
            <div className={`${cardClass} p-5`}>
              <div className="mb-4">
                <h2 className="text-lg font-bold text-white">Export without protection</h2>
              </div>

              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-3" role="radiogroup" aria-label="Format">
                  <BackupOptionCard
                    id="raw_csv"
                    title="CSV files"
                    description="For a spreadsheet or another app."
                    icon={<Database size={20} />}
                    selected={exportFormat === "raw_csv"}
                    onSelect={(id) => setExportFormat(id as any)}
                    warning
                  />
                  <BackupOptionCard
                    id="raw_zip"
                    title="Everything"
                    description="All data and files in one ZIP."
                    icon={<FileText size={20} />}
                    selected={exportFormat === "raw_zip"}
                    onSelect={(id) => setExportFormat(id as any)}
                    warning
                  />
                </div>

                <Button busy={isBackingUp} className="w-full" onClick={() => handleBackup(true)}>
                  {!isBackingUp ? <><Download size={16} /> Export</> : progress ? `${progress.stage} ${Math.round(progress.progress)}%` : "Working"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={showSecurityWarning}
        onClose={() => setShowSecurityWarning(false)}
        onConfirm={() => void confirmSecurityWarning()}
        title="Export without protection?"
        message="Everyone who gets this file can read all your passwords. Delete it as soon as you have used it."
        confirmText="Export"
      />
    </div>
  );
};

export default BackupSettings;
