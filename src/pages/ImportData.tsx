import React, { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/auth";
import { useDropzone } from "react-dropzone";
import {
  ChevronLeft,
  Upload,
  FileText,
  Shield,
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
  Lock,
} from "lucide-react";
import HushKeyBackupService from "../services/hushkeyBackup";
import type { BackupData } from "../services/hushkeyBackup";
import BackupService from "../services/backupService";
import type { RestoreResult } from "../services/backupService";
import type { Item } from "../../types";
import { typeLabel } from "../components/itemTypes";
import { PageHeader } from "../components/ui/PageHeader";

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
        setError("Invalid file format. Please upload .hkb or .zip files.");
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
      setError("Failed to read ZIP: " + e.message);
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
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6"><PageHeader title="Import" backTo="/settings/backup" backLabel="Backup and import" /></div>

      <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden min-h-[400px] flex flex-col">
        <div className="flex-1 p-5 md:p-8 flex flex-col items-center justify-center">
          {/* UPLOAD STEP */}
          {step === "upload" && (
            <div
              {...getRootProps()}
              className={`w-full max-w-xl h-64 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-colors ${
                isDragActive
                  ? "border-primary-500 bg-primary-500/10"
                  : "border-gray-700 hover:border-gray-600"
              }`}
            >
              <input {...getInputProps()} />
              <div className="p-4 bg-gray-800 rounded-full mb-4 text-gray-400">
                <Upload size={32} />
              </div>
              <p className="text-lg font-bold text-white mb-2">
                Choose a file
              </p>
              <p className="text-gray-400 text-sm">
                Or drop it here. HushKey files: .hkb or .zip
              </p>
            </div>
          )}

          {/* DECRYPT STEP */}
          {step === "decrypt" && (
            <div className="w-full max-w-sm space-y-6 animate-fade-in">
              <div className="text-center">
                <div className="mx-auto w-16 h-16 bg-primary-600/20 rounded-full flex items-center justify-center mb-4">
                  <Lock size={32} className="text-primary-400" />
                </div>
                <h2 className="text-xl font-bold text-white">
                  This file has a password
                </h2>
                <p className="text-gray-400 mt-2">
                  {file?.name.endsWith(".zip")
                    ? "Enter the password for this encrypted ZIP."
                    : "Enter the password (or PIN) of this backup."}
                </p>
              </div>

              <input
                type="password"
                value={file?.name.endsWith(".zip") ? password : pin}
                onChange={(e) =>
                  file?.name.endsWith(".zip")
                    ? setPassword(e.target.value)
                    : setPin(e.target.value)
                }
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-center text-lg text-white focus:border-primary-500 focus:outline-none"
                aria-label="Password of the file"
                placeholder="Password"
                autoFocus
              />

              <button
                onClick={handleDecrypt}
                disabled={(!pin && !password) || isProcessing}
                className="w-full py-3 bg-primary-600 hover:bg-primary-700 text-white font-bold rounded-xl transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isProcessing ? (
                  <Loader2 className="animate-spin mx-auto" />
                ) : (
                  "Open file"
                )}
              </button>
            </div>
          )}

          {/* PREVIEW STEP */}
          {step === "preview" && (
            <div className="w-full h-full flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div className="flex gap-4">
                  <h2 className="text-xl font-bold text-white">Choose what to add</h2>
                  <button
                    onClick={toggleSelectAll}
                    className="text-sm text-primary-400 hover:text-primary-300"
                  >
                    All or none
                  </button>
                </div>
                <span className="text-gray-400">
                  {previewItems.filter((i) => i.selected).length} selected
                </span>
              </div>

              <div className="flex-1 overflow-y-auto border border-gray-800 rounded-xl bg-gray-950/50 p-2 space-y-2 max-h-[400px]">
                {previewItems.length > 0 ? (
                  previewItems.map((item) => (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.selected}
                      key={item.id}
                      onClick={() => toggleSelect(item.id)}
                      className={`w-full text-left p-3 rounded-lg flex items-center gap-4 cursor-pointer border transition-colors ${
                        item.selected
                          ? "bg-primary-500/10 border-primary-500/50"
                          : "bg-gray-800 border-transparent hover:bg-gray-800/80"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded border flex items-center justify-center ${
                          item.selected
                            ? "bg-primary-500 border-primary-500"
                            : "border-gray-600"
                        }`}
                      >
                        {item.selected && (
                          <CheckCircle size={14} className="text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="text-white font-medium">
                          {item.name}
                        </div>
                        <div className="text-xs text-gray-400">
                          {typeLabel(item.type)}{item.desc && `, ${item.desc}`}
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="text-center text-gray-400 py-10">
                    This file has no items.
                  </div>
                )}
              </div>

              <div className="mt-6 flex gap-4">
                <button
                  onClick={() => setStep("upload")}
                  className="px-6 py-3 bg-gray-800 text-gray-300 font-bold rounded-xl hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  onClick={processImport}
                  disabled={previewItems.filter((i) => i.selected).length === 0}
                  className="flex-1 py-3 bg-primary-600 text-white font-bold rounded-xl hover:bg-primary-700 disabled:opacity-50"
                >
                  Add to my vault
                </button>
              </div>
            </div>
          )}

          {/* PROCESSING STEP */}
          {step === "processing" && (
            <div className="text-center py-12">
              <Loader2
                size={48}
                className="animate-spin text-primary-400 mx-auto mb-6"
              />
              <h2 className="text-2xl font-bold text-white mb-2">
                Adding your items
              </h2>
              <p className="text-gray-400 mb-6">
                Keep this page open.
              </p>

              <div className="w-64 h-2 bg-gray-800 rounded-full mx-auto overflow-hidden">
                <div
                  className="h-full bg-primary-500 transition duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-gray-400 mt-2">{progress}%</p>
            </div>
          )}

          {/* COMPLETE STEP */}
          {step === "complete" && (
            <div className="text-center py-12 duration-300">
              <div
                className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 ${
                  result?.failed.length
                    ? "bg-yellow-500/20 text-yellow-500"
                    : "bg-emerald-500/20 text-emerald-500"
                }`}
              >
                {result?.failed.length ? (
                  <AlertCircle size={40} />
                ) : (
                  <CheckCircle size={40} />
                )}
              </div>
              <h2 className="text-2xl font-bold text-white mb-2">
                {result?.failed.length
                  ? "Some things were not added"
                  : "Done"}
              </h2>
              <p className="text-gray-400 mb-8">
                Added {result?.items} items, {result?.vaults} vaults,{" "}
                {result?.categories} categories and {result?.files} files.
              </p>
              {!!result?.failed.length && (
                <div className="mb-8 max-w-md mx-auto text-left bg-yellow-900/20 border border-yellow-900/50 rounded-xl p-4">
                  <p className="text-yellow-200 font-medium mb-2">
                    Not imported ({result.failed.length}). Keep your backup file.
                  </p>
                  <ul className="text-sm text-gray-300 list-disc pl-5 max-h-48 overflow-y-auto">
                    {result.failed.map((name, i) => (
                      <li key={i}>{name}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                onClick={() => navigate("/")}
                className="px-8 py-3 bg-white text-gray-900 font-bold rounded-xl hover:bg-gray-100"
              >
                Go to my vaults
              </button>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="mt-6 p-4 bg-red-900/20 border border-red-900/50 rounded-xl text-red-300 flex items-center gap-3" role="alert">
              <AlertCircle size={20} />
              {error}
              <button aria-label="Close"
                onClick={() => setError(null)}
                className="tap ml-auto hover:text-red-300"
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
