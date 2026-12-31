import React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

interface ConfirmDialogProps {
  icon?: React.ReactNode;
  title: string;
  action: string;
  cancel?: string;
  tone?: "danger" | "warning" | "info";
  onAction: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

const TONES = {
  danger: "bg-fixbg text-fix",
  warning: "bg-soft text-lamp",
  info: "bg-soft text-acc",
};

/** Asks before something that cannot be undone, or that others will notice. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  icon, title, action, cancel = "Cancel", tone = "danger", onAction, onClose, children,
}) => (
  <Dialog label={title} onClose={onClose} className="max-w-sm p-6 text-center overflow-y-auto">
    <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4 ${TONES[tone]}`}>
      {icon ?? <AlertTriangle size={22} />}
    </div>
    <h3 className="text-window-title text-ink mb-2">{title}</h3>
    <div className="text-body text-dim mb-6 whitespace-pre-line">{children}</div>
    <div className="flex gap-3">
      <Button className="flex-1" onClick={onClose}>
        {cancel}
      </Button>
      <Button
        variant={tone === "danger" ? "danger" : "primary"}
        className="flex-1"
        onClick={() => {
          onAction();
          onClose();
        }}
      >
        {action}
      </Button>
    </div>
  </Dialog>
);
