import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useAuthStore } from "../../stores/auth";
import { closeToast, useFeedback } from "../../stores/feedback";
import { useClipboard } from "../../stores/clipboard";
import ConfirmationModal from "../ConfirmationModal";
import { IconButton } from "./IconButton";

/** Shows the messages and questions of stores/feedback, and when the clipboard clears */
export const Feedback: React.FC = () => {
  const { toasts, question } = useFeedback();
  const { copiedId, secondsLeft, clearAfter } = useClipboard();
  const isLocked = useAuthStore((state) => state.user !== null && !state.isUnlocked);
  const [dismissedCopy, setDismissedCopy] = useState(false);

  useEffect(() => {
    if (copiedId && secondsLeft === clearAfter) setDismissedCopy(false);
  }, [copiedId, secondsLeft, clearAfter]);

  useEffect(() => {
    if (isLocked) setDismissedCopy(true);
  }, [isLocked]);

  const copied = copiedId !== null;
  const showClipboardToast = !isLocked && copied && clearAfter > 0 && secondsLeft > 0 && !dismissedCopy;

  return (
    <>
      <p className="sr-only" role="status">{copied ? "Copied" : ""}</p>
      <div className="fixed inset-x-0 z-[80] flex flex-col items-center gap-2 px-4 pointer-events-none bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-8">
        {showClipboardToast && (
          <div
            role="status"
            className="hk-toast pointer-events-auto inline-flex items-center gap-[11px] max-w-full min-h-[var(--size-control-large)] pl-4 pr-2 py-1.5 rounded-toast text-menu-item animate-fade-in"
          >
            <svg
              className="w-[18px] h-[18px] -rotate-90 shrink-0 fill-none stroke-current stroke-[3]"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" className="opacity-20" />
              <circle
                cx="12"
                cy="12"
                r="9"
                pathLength={1}
                strokeLinecap="round"
                strokeDasharray="1 1"
                strokeDashoffset={1 - secondsLeft / clearAfter}
                className="transition-[stroke-dashoffset] duration-1000 ease-linear"
              />
            </svg>
            <span className="tabular-nums">Clipboard clears in {secondsLeft}s</span>
            <IconButton
              label="Close message"
              className="w-8 h-8 !text-toast-ink hover:!bg-black/10"
              onClick={() => setDismissedCopy(true)}
            >
              <X size={16} />
            </IconButton>
          </div>
        )}
        {toasts.map(({ id, text, kind }) => (
          <div
            key={id}
            role={kind === "error" ? "alert" : "status"}
            className={`pointer-events-auto inline-flex items-center gap-[11px] max-w-sm min-h-[var(--size-control-large)] pl-4 pr-2 py-1.5 rounded-toast text-menu-item animate-fade-in ${
              kind === "error" ? "hk-btn-danger shadow-window" : "hk-toast"
            }`}
          >
            <span className="flex-1 break-words">{text}</span>
            <IconButton
              label="Close message"
              className={`w-8 h-8 ${kind === "error" ? "!text-fix hover:!bg-hover" : "!text-toast-ink hover:!bg-black/10"}`}
              onClick={() => closeToast(id)}
            >
              <X size={16} />
            </IconButton>
          </div>
        ))}
      </div>
      {question && (
        <ConfirmationModal
          isOpen
          title={question.title}
          message={question.message}
          confirmText={question.confirmText}
          type={question.type}
          onClose={() => question.answer(false)}
          onConfirm={() => question.answer(true)}
        />
      )}
    </>
  );
};
