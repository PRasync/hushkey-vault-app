/**
 * File Attachments Component
 * Upload, view, download, and delete file attachments
 * Deletions are staged during editing and committed by the parent on save.
 */
import React, { useState, useRef, useEffect } from "react";
import { Download, Eye, Trash2, File, Plus, Undo2 } from "lucide-react";
import AttachmentsService, {
  FileMetadata,
  UploadProgress,
} from "../services/attachmentsService";
import { useAuthStore } from "../stores/auth";
import { ItemType } from "../../types";
import ConfirmationModal from "./ConfirmationModal";
import { Dialog, DialogHeader } from "./ui/Dialog";
import { IconButton } from "./ui/IconButton";


interface FileAttachmentsProps {
  itemId: string;
  itemType: ItemType;
  attachments: FileMetadata[];
  onAttachmentsChange: () => void;
  isEditing?: boolean;
  /** Called whenever the set of staged-for-deletion IDs changes */
  onPendingDeletesChange?: (ids: string[]) => void;
  /** Parent resets this to [] after a successful save or cancel */
  pendingDeleteIds?: string[];
}

export const FileAttachments: React.FC<FileAttachmentsProps> = ({
  itemId,
  itemType,
  attachments,
  onAttachmentsChange,
  isEditing = false,
  onPendingDeletesChange,
  pendingDeleteIds = [],
}) => {
  const { user, masterKey } = useAuthStore();
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(
    null
  );
  const [viewingFile, setViewingFile] = useState<string | null>(null);
  const closePreview = () => {
    if (viewingFile) URL.revokeObjectURL(viewingFile);
    setViewingFile(null);
    setViewingMimeType(null);
  };
  const [viewingMimeType, setViewingMimeType] = useState<string | null>(null);
  const [showDownloadWarning, setShowDownloadWarning] = useState<string | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Local staged deletes – kept in sync with parent via callback
  const [localPendingDeletes, setLocalPendingDeletes] = useState<string[]>(pendingDeleteIds);

  // Sync from parent (e.g. parent resets to [] on cancel)
  useEffect(() => {
    setLocalPendingDeletes(pendingDeleteIds);
  }, [pendingDeleteIds]);

  const notifyParent = (ids: string[]) => {
    setLocalPendingDeletes(ids);
    onPendingDeletesChange?.(ids);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !user || !masterKey) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      setError(null);

      if (!AttachmentsService.isFileTypeAllowed(file.type)) {
        setError("This type of file cannot be added");
        return;
      }

      if (!AttachmentsService.isFileSizeValid(file.size)) {
        setError(
          `File size exceeds ${AttachmentsService.getMaxFileSize() / 1024 / 1024
          }MB`
        );
        return;
      }

      setUploading(true);
      setUploadProgress({ loaded: 0, total: 100, percentage: 0 });

      try {
        await AttachmentsService.uploadFile(
          file,
          itemId,
          user.id,
          masterKey,
          (progress) => setUploadProgress(progress)
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "The file was not added");
        break;
      }
    }

    setUploading(false);
    setUploadProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    onAttachmentsChange();
  };

  const handleView = async (fileId: string, mimeType: string) => {
    if (!masterKey) return;

    if (itemType === ItemType.FILE) {
      setShowDownloadWarning(fileId);
      return;
    }

    try {
      const url = await AttachmentsService.viewFile(fileId, masterKey);
      setViewingFile(url);
      setViewingMimeType(mimeType);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The file does not open");
    }
  };

  const handleDownload = async (fileId: string, fileName: string) => {
    if (!masterKey) return;
    setShowDownloadWarning(fileId);
  };

  const performDownload = async (fileId: string) => {
    if (!masterKey) return;
    try {
      const { blob, fileName } = await AttachmentsService.downloadFile(
        fileId,
        masterKey
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      setShowDownloadWarning(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The file was not downloaded");
    }
  };

  const stageDelete = (fileId: string) => {
    notifyParent([...localPendingDeletes, fileId]);
  };

  const unstageDelete = (fileId: string) => {
    notifyParent(localPendingDeletes.filter((id) => id !== fileId));
  };

  // Visible attachments: all except those staged for deletion (unless viewing)
  const visibleAttachments = attachments.filter(
    (f) => !localPendingDeletes.includes(f.id)
  );
  const markedForDelete = attachments.filter((f) =>
    localPendingDeletes.includes(f.id)
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-body-strong text-ink">Attachments</h2>
        {isEditing && (
          <IconButton label="Add files" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            <Plus size={20} />
          </IconButton>
        )}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileSelect}
        className="hidden"
      />

      {error && (
        <div className="p-3 bg-fixbg rounded-control text-fix text-label font-semibold">
          {error}
        </div>
      )}

      {uploading && uploadProgress && (
        <div className="p-4 bg-well rounded-control shadow-well">
          <div className="flex items-center justify-between mb-2">
            <span className="text-body text-ink">Uploading</span>
            <span className="text-label text-dim tabular-nums">
              {uploadProgress.percentage}%
            </span>
          </div>
          <div className="w-full bg-line rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-acc h-full rounded-full transition-[width]"
              style={{ width: `${uploadProgress.percentage}%` }}
            />
          </div>
        </div>
      )}

      {isEditing && (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="hk-drop"
        >
          <File size={26} className="text-acc" />
          <b>Choose files</b>
          <span className="text-label">Encrypted before upload</span>
        </button>
      )}

      <div className="space-y-2">
        {visibleAttachments.map((file) => (
          <div
            key={file.id}
            className="flex items-center justify-between px-3 py-2.5 bg-soft hover:bg-hover rounded-control transition-colors"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <File className="w-5 h-5 text-dim flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-body text-ink truncate">{file.name}</p>
                <p className="text-label text-dim">
                  {(file.size / 1024).toFixed(1)} KB
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {!isEditing &&
                (file.mimeType.startsWith("image/") ||
                  file.mimeType === "application/pdf" ||
                  file.mimeType === "text/plain") && (
                  <IconButton label={`View ${file.name}`} onClick={() => handleView(file.id, file.mimeType)}>
                    <Eye size={16} />
                  </IconButton>
                )}
              {!isEditing && (
                <IconButton label={`Download ${file.name}`} onClick={() => handleDownload(file.id, file.name)}>
                  <Download size={16} />
                </IconButton>
              )}
              {isEditing && (
                <IconButton label={`Delete ${file.name}`} className="!text-fix" onClick={() => stageDelete(file.id)}>
                  <Trash2 size={16} />
                </IconButton>
              )}
            </div>
          </div>
        ))}

        {/* Show staged-for-deletion files with undo option */}
        {isEditing && markedForDelete.map((file) => (
          <div
            key={file.id}
            className="flex items-center justify-between px-3 py-2.5 bg-fixbg rounded-control opacity-80"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <File className="w-5 h-5 text-fix flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-fix truncate line-through">{file.name}</p>
                <p className="text-label text-fix">Goes away when you save</p>
              </div>
            </div>
            <IconButton label={`Keep ${file.name}`} onClick={() => unstageDelete(file.id)}>
              <Undo2 size={16} />
            </IconButton>
          </div>
        ))}

        {attachments.length === 0 && !isEditing && (
          <div className="text-center py-2 text-dim text-label">
            No files
          </div>
        )}
      </div>

      {viewingFile && (
        <Dialog label="Preview" onClose={closePreview} className="max-w-4xl">
          <DialogHeader title="Preview" onClose={closePreview} />
          <div className="p-4">
            {viewingMimeType?.startsWith("image/") ? (
              <img
                src={viewingFile}
                alt="Preview"
                className="w-full h-auto max-h-[70vh] object-contain rounded-control"
              />
            ) : viewingMimeType === "text/plain" ? (
              <iframe
                src={viewingFile}
                className="w-full h-[70vh] rounded-control bg-white"
                sandbox="allow-same-origin"
                title="Preview"
              />
            ) : viewingMimeType === "application/pdf" ? (
              <iframe
                src={viewingFile}
                className="w-full h-[70vh] rounded-control bg-white"
                sandbox="allow-same-origin"
                title="Preview"
              />
            ) : (
              <div className="flex items-center justify-center h-[70vh] text-dim">
                <p>This file has no preview</p>
              </div>
            )}
          </div>
        </Dialog>
      )}

      <ConfirmationModal
        isOpen={!!showDownloadWarning}
        onClose={() => setShowDownloadWarning(null)}
        onConfirm={() => void performDownload(showDownloadWarning!)}
        title="Download this file?"
        message="The copy on your device is not protected."
        confirmText="Download"
        type="warning"
      />
    </div>
  );
};

export default FileAttachments;
