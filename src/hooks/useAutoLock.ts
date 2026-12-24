import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/auth";

/**
 * Lock after some minutes without activity.
 * 0 locks as soon as the app is left. A negative value never locks.
 */
export const useAutoLock = () => {
  const navigate = useNavigate();
  const { lock, isUnlocked, updateActivity, autoLockMinutes } = useAuthStore();

  useEffect(() => {
    if (!isUnlocked || autoLockMinutes < 0) return;

    const lockNow = () => {
      lock().catch(console.error);
      navigate("/", { replace: true });
    };
    const timeIsOver = () =>
      autoLockMinutes > 0 &&
      Date.now() - useAuthStore.getState().lastActivity >= autoLockMinutes * 60 * 1000;
    const check = () => {
      if (timeIsOver()) lockNow();
    };
    // A sleeping phone runs no timers. The first tap must not count as
    // activity when the time was already over.
    const onActivity = () => (timeIsOver() ? lockNow() : updateActivity());
    const onVisibility = () => {
      if (document.hidden && autoLockMinutes === 0) lockNow();
      else if (!document.hidden) check();
    };

    check();
    const interval = setInterval(check, 10000);
    const events = ["mousedown", "keydown", "scroll", "touchstart"];
    events.forEach((name) => window.addEventListener(name, onActivity, true));
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      events.forEach((name) => window.removeEventListener(name, onActivity, true));
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isUnlocked, autoLockMinutes, lock, navigate, updateActivity]);
};
