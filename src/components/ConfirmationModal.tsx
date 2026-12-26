import React from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog } from "./ui/Dialog";
import { Button } from "./ui/Button";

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
  danger: "bg-red-900/30 text-red-400",
  warning: "bg-amber-900/30 text-amber-400",
  info: "bg-primary-900/30 text-primary-400",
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
      <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4 ${STYLES[type]}`}>
        <AlertTriangle size={24} />
      </div>
      <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
      <p className="text-gray-300 mb-6 whitespace-pre-line">{message}</p>
      <div className="flex gap-3">
        <Button className="flex-1"
          onClick={onClose}>
          {cancelText}
        </Button>
        <Button
          variant={type === "danger" ? "danger" : "primary"}
          className="flex-1"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmText}
        </Button>
      </div>
      {children}
    </Dialog>
  );
};

export default ConfirmationModal;
