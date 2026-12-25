import React from "react";
import { X } from "lucide-react";
import { closeToast, useFeedback } from "../../stores/feedback";
import { useClipboard } from "../../stores/clipboard";
import ConfirmationModal from "../ConfirmationModal";
import { IconButton } from "./IconButton";

/** Shows the messages and questions of stores/feedback */
export const Feedback: React.FC = () => {
  const { toasts, question } = useFeedback();
  const copied = useClipboard((state) => state.copiedId !== null);

  return (
    <>
      <p className="sr-only" role="status">{copied ? "Copied" : ""}</p>
      <div className="fixed inset-x-0 z-[80] flex flex-col items-center gap-2 px-4 pointer-events-none bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-8">
        {toasts.map(({ id, text, kind }) => (
          <div
            key={id}
            role={kind === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-center gap-2 w-full max-w-sm pl-4 pr-2 py-2 rounded-xl border bg-gray-800 text-sm text-white shadow-xl animate-fade-in ${
              kind === "error" ? "border-red-500" : "border-gray-600"
            }`}
          >
            <span className="flex-1 break-words">{text}</span>
            <IconButton label="Close message" className="hover:bg-gray-700" onClick={() => closeToast(id)}>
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
