import React from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog } from "./ui/Dialog";

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: "danger" | "warning" | "info";
  children?: React.ReactNode;
}

const STYLES = {
  danger: { icon: "bg-red-900/30 text-red-400", button: "bg-red-600 hover:bg-red-700" },
  warning: { icon: "bg-amber-900/30 text-amber-400", button: "bg-amber-700 hover:bg-amber-800" },
  info: { icon: "bg-primary-900/30 text-primary-400", button: "bg-primary-600 hover:bg-primary-700" },
};

const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  type = "danger",
  children,
}) => {
  if (!isOpen) return null;

  return (
    <Dialog label={title} onClose={onClose} className="max-w-sm p-6 text-center overflow-y-auto">
      <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4 ${STYLES[type].icon}`}>
        <AlertTriangle size={28} />
      </div>
      <h3 className="text-xl font-bold text-white mb-2">{title}</h3>
      <p className="text-gray-300 text-sm mb-6 whitespace-pre-line">{message}</p>
      <div className="flex gap-3">
        <button
          onClick={onClose}
          className="flex-1 py-2 bg-gray-800 hover:bg-gray-750 border border-gray-700 text-gray-200 rounded-lg font-medium transition-colors"
        >
          {cancelText}
        </button>
        <button
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`flex-1 py-2 rounded-lg font-bold text-white transition-colors ${STYLES[type].button}`}
        >
          {confirmText}
        </button>
      </div>
      {children}
    </Dialog>
  );
};

export default ConfirmationModal;
