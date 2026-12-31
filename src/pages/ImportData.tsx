import React, { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/auth";
import { useDropzone } from "react-dropzone";
import { Upload, CheckCircle, AlertCircle, X, Lock } from "lucide-react";
import HushKeyBackupService from "../services/hushkeyBackup";
import type { BackupData } from "../services/hushkeyBackup";
import BackupService from "../services/backupService";
import type { RestoreResult } from "../services/backupService";
import type { Item } from "../../types";
import { typeLabel } from "../components/itemTypes";
import { PageHeader } from "../components/ui/PageHeader";
import { Button } from "../components/ui/Button";
import { cardClass } from "../components/ui/styles";

// Types for Preview Items
interface PreviewItem {
  id: string; // generated ID for tracking
  type: string;
  name: string;
  desc?: string;
  data: Item; // The item to import
  selected: boolean;
}

const ImportData: React.FC = () => {
  const navigate = useNavigate();
  const { masterKey } = useAuthStore();
  const [step, setStep] = useState<
    "upload" | "decrypt" | "preview" | "processing" | "complete"
  >("upload");
  const [file, setFile] = useState<File | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [backup, setBackup] = useState<BackupData | null>(null);
  const [result, setResult] = useState<RestoreResult | null>(null);
  const [previewItems, setPreviewItems] = useState<PreviewItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  const [password, setPassword] = useState("");

  // --- Step 1: File Drop ---
  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const f = acceptedFiles[0];
    if (f) {
      setError(null);
      if (f.name.endsWith(".hkb")) {
        setFile(f);
        setStep("decrypt");
      } else if (f.name.endsWith(".zip")) {
        setFile(f);
        handleParseZip(f);
      } else {
        setError("Use a .hkb or .zip file.");
      }
    }
  }, []);

  // @ts-ignore - Accept object structure is valid but types might be mismatching
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/json": [".hkb"],
      "application/zip": [".zip"],
    },
    maxFiles: 1,
  });

  const showPreview = (data: BackupData) => {
    setBackup(data);
    setPreviewItems(
      data.items.map((item, idx) => ({
        id: `item-${idx}`,
        type: item.type,
        name: item.name || "Untitled Item",
        desc:
          item.data?.username ||
          item.data?.content?.substring(0, 30) ||
          "No description",
        data: item,
        selected: true,
      }))
    );
    setStep("preview");
  };

  // --- Step 2: Decrypt (HKB or ZIP) ---
  const handleDecrypt = async () => {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    try {
      showPreview(
        file.name.endsWith(".zip")
          ? await BackupService.readEncryptedZip(file, password)
          : await HushKeyBackupService.read(file, pin, masterKey ?? undefined)
      );
    } catch (err: any) {
      setError("Decryption failed: " + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleParseZip = async (f: File) => {
    setIsProcessing(true);
    try {
      if (await BackupService.isEncryptedZip(f)) setStep("decrypt");
      else showPreview(await BackupService.readRawZip(f));
    } catch (e: any) {
      setError("This file cannot be opened. " + e.message);
      setStep("upload");
    } finally {
      setIsProcessing(false);
    }
  };

  // --- Step 3: Preview & Selection ---
  const toggleSelect = (id: string) => {
    setPreviewItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const toggleSelectAll = () => {
    const allSelected = previewItems.every((i) => i.selected);
    setPreviewItems((prev) =>
      prev.map((i) => ({ ...i, selected: !allSelected }))
    );
  };

  // --- Step 4: Process Import ---
  const processImport = async () => {
    if (!backup) return;
    setError(null);
    setStep("processing");
    setProgress(0);
    try {
      const chosen = previewItems.filter((i) => i.selected).map((i) => i.data);
      setResult(await BackupService.restore(backup, chosen, setProgress));
      setStep("complete");
    } catch (err: any) {
      setError("The import stopped. " + err.message);
      setStep("preview"); // Go back
    }
  };

  return (
    <div className="max-w-[var(--size-page)] mx-auto">
      {/* Header */}
      <div className="mb-6"><PageHeader title="Import" backTo="/settings/backup" backLabel="Backup and import" /></div>

      <div className={`${cardClass} overflow-hidden min-h-[400px] flex flex-col`}>
        <div className="flex-1 p-5 md:p-8 flex flex-col items-center justify-center">
          {/* UPLOAD STEP */}
          {step === "upload" && (
            <div
              {...getRootProps()}
              className={`hk-drop max-w-xl h-64 place-content-center ${
                isDragActive ? "bg-soft border-acc" : ""
              }`}
            >
              <input {...getInputProps()} aria-label="Backup file" />
              <Upload size={28} className="text-acc mb-1" />
              <b>Choose a file</b>
              <span className="text-label text-dim">
                Or drop it here. HushKey files: .hkb or .zip
              </span>
            </div>
          )}

          {/* DECRYPT STEP */}
          {step === "decrypt" && (
            <div className="w-full max-w-sm space-y-6 animate-fade-in">
              <div className="text-center">
                <div className="mx-auto w-14 h-14 bg-soft rounded-full flex items-center justify-center mb-4">
                  <Lock size={26} className="text-acc" />
                </div>
                <h2 className="text-window-title text-ink">
                  This file has a password
                </h2>
              </div>

              <div className="hk-card hk-fields hk-lit">
                <label className="hk-field">
                  <span>Password of the file</span>
                  <input
                    type="password"
                    value={file?.name.endsWith(".zip") ? password : pin}
                    onChange={(e) =>
                      file?.name.endsWith(".zip")
                        ? setPassword(e.target.value)
                        : setPin(e.target.value)
                    }
                    className="focus-visible:!shadow-none font-mono text-secret"
                    aria-label="Password of the file"
                    placeholder="Password"
                    autoFocus
                  />
                </label>
              </div>

              <Button
                variant="primary"
                className="w-full"
                onClick={handleDecrypt}
                busy={isProcessing}
                disabled={!pin && !password}
              >
                Open file
              </Button>
            </div>
          )}

          {/* PREVIEW STEP */}
          {step === "preview" && (
            <div className="w-full h-full flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-4">
                  <h2 className="text-window-title text-ink">Choose what to add</h2>
                  <Button variant="ghost" onClick={toggleSelectAll}>
                    All or none
                  </Button>
                </div>
                <span className="text-label text-dim tabular-nums">
                  {previewItems.filter((i) => i.selected).length} selected
                </span>
              </div>

              <div className="flex-1 overflow-y-auto border border-divider rounded-control bg-well p-2 space-y-2 max-h-[400px]">
                {previewItems.length > 0 ? (
                  previewItems.map((item) => (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.selected}
                      key={item.id}
                      onClick={() => toggleSelect(item.id)}
                      className={`w-full text-left p-3 rounded-control flex items-center gap-3.5 cursor-pointer border transition-colors ${
                        item.selected
                          ? "bg-soft border-acc"
                          : "bg-panel border-transparent hover:bg-hover"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                          item.selected
                            ? "bg-acc border-acc text-onacc"
                            : "border-line"
                        }`}
                      >
                        {item.selected && <CheckCircle size={14} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-body-strong text-ink truncate">
                          {item.name}
                        </div>
                        <div className="text-label text-dim truncate">
                          {typeLabel(item.type)}{item.desc && `, ${item.desc}`}
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="text-center text-dim py-10">
                    This file has no items.
                  </div>
                )}
              </div>

              <div className="mt-6 flex gap-4">
                <Button onClick={() => setStep("upload")}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  className="flex-1"
                  onClick={processImport}
                  disabled={previewItems.filter((i) => i.selected).length === 0}
                >
                  Add to my vault
                </Button>
              </div>
            </div>
          )}

          {/* PROCESSING STEP */}
          {step === "processing" && (
            <div className="text-center py-12">
              <h2 className="text-window-title text-ink mb-2">
                Adding your items
              </h2>
              <p className="text-body text-dim mb-6">
                Keep this page open.
              </p>

              <div className="w-64 h-2 bg-line rounded-full mx-auto overflow-hidden">
                <div
                  className="h-full bg-acc transition-[width] duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-label text-dim mt-2 tabular-nums">{progress}%</p>
            </div>
          )}

          {/* COMPLETE STEP */}
          {step === "complete" && (
            <div className="text-center py-12 duration-300">
              <div
                className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 ${
                  result?.failed.length
                    ? "bg-soft text-lamp"
                    : "bg-okbg text-ok"
                }`}
              >
                {result?.failed.length ? (
                  <AlertCircle size={40} />
                ) : (
                  <CheckCircle size={40} />
                )}
              </div>
              <h2 className="text-window-title text-ink mb-2">
                {result?.failed.length
                  ? "Some things were not added"
                  : "Done"}
              </h2>
              <p className="text-body text-dim mb-8">
                Added {result?.items} items, {result?.vaults} vaults,{" "}
                {result?.categories} categories and {result?.files} files.
              </p>
              {!!result?.failed.length && (
                <div className="mb-8 max-w-md mx-auto text-left bg-soft border border-divider rounded-card p-4">
                  <p className="text-lamp font-semibold mb-2">
                    Not imported ({result.failed.length}). Keep your backup file.
                  </p>
                  <ul className="text-dim list-disc pl-5 max-h-48 overflow-y-auto">
                    {result.failed.map((name, i) => (
                      <li key={i}>{name}</li>
                    ))}
                  </ul>
                </div>
              )}

              <Button variant="primary" onClick={() => navigate("/")}>
                Go to my vaults
              </Button>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="mt-6 p-4 bg-fixbg rounded-card text-fix flex items-center gap-3 font-semibold" role="alert">
              <AlertCircle size={20} className="shrink-0" />
              <span>{error}</span>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setError(null)}
                className="tap ml-auto hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImportData;
