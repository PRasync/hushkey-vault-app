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
import { Button } from "../components/ui/Button";
import { FieldGroup } from "../components/ui/FieldGroup";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { Tabs } from "../components/ui/Tabs";
import { Tag } from "../components/ui/Tag";
import ConfirmationModal from "../components/ConfirmationModal";
import { cardClass } from "../components/ui/styles";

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
          className={`p-4 rounded-card flex items-center gap-3 font-semibold ${
            alert.type === "error"
              ? "bg-fixbg text-fix"
              : alert.type === "warning"
              ? "bg-soft text-lamp border border-divider"
              : "bg-okbg text-ok"
          }`}
        >
          {alert.type === "error" ? (
            <XCircle size={20} className="shrink-0" />
          ) : alert.type === "warning" ? (
            <AlertTriangle size={20} className="shrink-0" />
          ) : (
            <CheckCircle size={20} className="shrink-0" />
          )}
          <span>{alert.message}</span>
        </div>
      )}

      <Tabs
        label="Backup and import"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          { value: "backup", label: "Backup" },
          { value: "import", label: "Import and export" },
        ]}
      />

      {activeTab === "backup" ? (
        <div className="space-y-6 animate-fade-in">
          {/* Health Card */}
          {!health && !healthFailed && <Skeleton rows={1} />}
          {health && (
            <div className={`${cardClass} p-5`}>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-window-title text-ink">Backup status</h2>
                    <Tag tone={health.status === "healthy" ? "ok" : health.status === "warning" ? "quiet" : "fix"}>
                      {{ healthy: "Up to date", warning: "Getting old", critical: "Too old", never: "No backup" }[health.status]}
                    </Tag>
                  </div>
                  <p className="text-body text-dim">{health.recommendation}</p>
                  <div className="text-label text-dim">
                    Last backup: {lastBackup ? lastBackup.toLocaleString() : "Never"}
                  </div>
                </div>
                <div
                  className={`p-3 rounded-control shrink-0 ${
                    health.status === "healthy"
                      ? "bg-okbg text-ok"
                      : health.status === "warning"
                      ? "bg-soft text-lamp"
                      : "bg-fixbg text-fix"
                  }`}
                >
                  <Shield size={28} />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Create Backup */}
            <div className={`${cardClass} p-5`}>
              <h2 className="mb-4 text-window-title text-ink">Make a backup</h2>

              <div className="space-y-4">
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
                  <FieldGroup className="animate-fade-in">
                    <label htmlFor="archive-password" className="hk-field">
                      <span>Password for the ZIP</span>
                      <input
                        id="archive-password"
                        type="password"
                        value={zipPassword}
                        onChange={(e) => setZipPassword(e.target.value)}
                        placeholder="At least 12 characters"
                        className="focus-visible:!shadow-none font-mono text-secret"
                      />
                    </label>
                  </FieldGroup>
                )}

                {selectedFormat === "hkb" && (
                  <div className="space-y-1.5 animate-fade-in">
                    <FieldGroup>
                      <label htmlFor="set-backup-password" className="hk-field">
                        <span>Password for the backup</span>
                        <input
                          id="set-backup-password"
                          type="password"
                          value={hkbPin}
                          onChange={(e) => setHkbPin(e.target.value)}
                          placeholder="At least 12 characters"
                          className="focus-visible:!shadow-none font-mono text-secret"
                        />
                      </label>
                    </FieldGroup>
                    <p className="px-1 text-label text-dim">You need it to restore the backup.</p>
                  </div>
                )}

                <Button
                  variant="primary"
                  busy={isBackingUp}
                  className="w-full"
                  onClick={() => handleBackup(false)}
                  disabled={selectedFormat === "zip" ? !zipPassword : !hkbPin}
                >
                  {!isBackingUp ? (
                    <>
                      <Download size={16} /> Download backup
                    </>
                  ) : progress ? (
                    `${progress.stage} ${Math.round(progress.progress)}%`
                  ) : (
                    "Working"
                  )}
                </Button>
              </div>
            </div>

            {/* Restore Section */}
            <div className={`${cardClass} p-5 flex flex-col`}>
              <h2 className="mb-3 text-window-title text-ink">Restore a backup</h2>
              <p className="mb-6 text-body text-dim">Adds copies. It never changes what you have.</p>

              <Button
                className="w-full mt-auto"
                onClick={() => navigate("/import")}
              >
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
            <div className={`${cardClass} p-5 flex flex-col`}>
              <h2 className="mb-3 text-window-title text-ink">Import</h2>
              <p className="mb-6 text-body text-dim">From a HushKey file. You choose the items first.</p>

              <Button
                variant="primary"
                className="w-full mt-auto"
                onClick={() => navigate("/import")}
              >
                <Upload size={18} />
                Choose a file
              </Button>
            </div>

            {/* Export Section */}
            <div className={`${cardClass} p-5`}>
              <h2 className="mb-4 text-window-title text-ink">Export without protection</h2>

              <div className="space-y-4">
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
                  {!isBackingUp ? (
                    <>
                      <Download size={16} /> Export
                    </>
                  ) : progress ? (
                    `${progress.stage} ${Math.round(progress.progress)}%`
                  ) : (
                    "Working"
                  )}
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
