import React from "react";
import { ConfirmDialog } from "./ui/ConfirmDialog";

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
    <ConfirmDialog
      title={title}
      action={confirmText}
      cancel={cancelText}
      tone={type}
      onAction={onConfirm}
      onClose={onClose}
    >
      {message}
      {children}
    </ConfirmDialog>
  );
};

export default ConfirmationModal;
