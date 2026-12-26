import { useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ask } from "../stores/feedback";

const askToDiscard = () =>
  ask({
    title: "Discard your changes?",
    message: "You have not saved them yet.",
    confirmText: "Discard",
    type: "warning",
  });

let guard: (() => Promise<boolean>) | null = null;

/** Ask this before moving away with a button. True when there is nothing to lose, or the user does not mind. */
export const canLeave = async () => !guard || guard();

/**
 * Asks before typed text gets lost: by the Back button of the phone or the
 * browser, by a link, or by closing the tab.
 *
 * The router cannot stop the Back button. So there is one more step in the
 * history while something is unsaved: Back only takes that step away, and we
 * can still ask.
 */
export function useUnsavedChanges(isDirty: boolean) {
  const navigate = useNavigate();
  const hasStep = useRef(false);

  /** Take the extra step away again. Do this before moving to another page. */
  const release = useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!hasStep.current) return resolve();
        hasStep.current = false;
        window.addEventListener("popstate", () => resolve(), { once: true });
        window.history.back();
      }),
    []
  );

  useEffect(() => {
    if (!isDirty) {
      void release();
      return;
    }
    const addStep = () => {
      window.history.pushState(window.history.state, "", window.location.href);
      hasStep.current = true;
    };
    if (!hasStep.current) addStep();

    const onBack = async () => {
      if (!hasStep.current) return;
      hasStep.current = false;
      if (await askToDiscard()) navigate(-1);
      else addStep();
    };
    const onClick = async (event: MouseEvent) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#/"]');
      if (!link || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (!(await askToDiscard())) return;
      await release();
      navigate(link.hash.slice(1));
    };
    const ownGuard = async () => {
      if (!(await askToDiscard())) return false;
      await release();
      return true;
    };
    guard = ownGuard;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();

    window.addEventListener("popstate", onBack);
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      if (guard === ownGuard) guard = null;
      window.removeEventListener("popstate", onBack);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [isDirty, navigate, release]);

  /** True when there is nothing to lose, or the user does not mind */
  const confirmDiscard = useCallback(async () => !isDirty || askToDiscard(), [isDirty]);

  return { release, confirmDiscard };
}
