/** Short messages and yes/no questions, instead of the pop-ups of the browser */
import { create } from "zustand";

type Kind = "info" | "error";

export interface Question {
  title: string;
  message: string;
  confirmText: string;
  type?: "danger" | "warning" | "info";
}

interface FeedbackState {
  toasts: { id: number; text: string; kind: Kind }[];
  question: (Question & { answer: (yes: boolean) => void }) | null;
}

export const useFeedback = create<FeedbackState>(() => ({ toasts: [], question: null }));

let lastId = 0;

export const closeToast = (id: number) =>
  useFeedback.setState(({ toasts }) => ({ toasts: toasts.filter((toast) => toast.id !== id) }));

export function toast(text: string, kind: Kind = "info") {
  const id = ++lastId;
  useFeedback.setState(({ toasts }) => ({
    toasts: [...toasts.filter((other) => other.text !== text), { id, text, kind }].slice(-3),
  }));
  // Errors stay longer: they often need to be read twice
  setTimeout(() => closeToast(id), kind === "error" ? 10000 : 4000);
}

export const toastError = (text: string) => toast(text, "error");

export const ask = (question: Question) =>
  new Promise<boolean>((resolve) => {
    useFeedback.getState().question?.answer(false);
    useFeedback.setState({
      question: {
        ...question,
        answer: (yes) => {
          useFeedback.setState({ question: null });
          resolve(yes);
        },
      },
    });
  });

/** For the lock: messages can hold names, and an open question must not work any more */
export function closeAll() {
  useFeedback.getState().question?.answer(false);
  useFeedback.setState({ toasts: [] });
}
