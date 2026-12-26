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
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-white">Attachments</h2>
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
        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400">
          {error}
        </div>
      )}

      {uploading && uploadProgress && (
        <div className="p-4 bg-gray-800 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-300">Uploading</span>
            <span className="text-xs text-gray-400">
              {uploadProgress.percentage}%
            </span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2">
            <div
              className="bg-primary-500 h-2 rounded-full"
              style={{ width: `${uploadProgress.percentage}%` }}
            />
          </div>
        </div>
      )}

      <div className="space-y-2">
        {visibleAttachments.map((file) => (
          <div
            key={file.id}
            className="flex items-center justify-between p-3 bg-gray-800 rounded-lg hover:bg-gray-750 transition-colors"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <File className="w-5 h-5 text-gray-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-gray-200 truncate">{file.name}</p>
                <p className="text-xs text-gray-400">
                  {(file.size / 1024).toFixed(1)} KB
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!isEditing &&
                (file.mimeType.startsWith("image/") ||
                  file.mimeType === "application/pdf" ||
                  file.mimeType === "text/plain") && (
                  <IconButton label={`View ${file.name}`} className="hover:bg-gray-700" onClick={() => handleView(file.id, file.mimeType)}>
                  <Eye size={16} />
                </IconButton>
                )}
              {!isEditing && (
                <IconButton label={`Download ${file.name}`} className="hover:bg-gray-700" onClick={() => handleDownload(file.id, file.name)}>
                  <Download size={16} />
                </IconButton>
              )}
              {isEditing && (
                <IconButton label={`Delete ${file.name}`} className="hover:bg-gray-700 !text-red-400" onClick={() => stageDelete(file.id)}>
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
            className="flex items-center justify-between p-3 bg-red-900/10 border border-red-900/20 rounded-lg opacity-60"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <File className="w-5 h-5 text-red-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-red-300 truncate line-through">{file.name}</p>
                <p className="text-xs text-red-300">Goes away when you save</p>
              </div>
            </div>
            <IconButton label={`Keep ${file.name}`} className="hover:bg-gray-700" onClick={() => unstageDelete(file.id)}>
                  <Undo2 size={16} />
                </IconButton>
          </div>
        ))}

        {attachments.length === 0 && !isEditing && (
          <div className="text-center py-2 text-gray-400 text-xs">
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
                className="w-full h-auto max-h-[70vh] object-contain rounded-lg"
              />
            ) : viewingMimeType === "text/plain" ? (
              <iframe
                src={viewingFile}
                className="w-full h-[70vh] rounded-lg bg-white"
                sandbox="allow-same-origin"
                title="Preview"
              />
            ) : viewingMimeType === "application/pdf" ? (
              <iframe
                src={viewingFile}
                className="w-full h-[70vh] rounded-lg bg-white"
                sandbox="allow-same-origin"
                title="Preview"
              />
            ) : (
              <div className="flex items-center justify-center h-[70vh] text-gray-400">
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
