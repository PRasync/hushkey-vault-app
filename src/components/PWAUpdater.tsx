import { useRegisterSW } from "virtual:pwa-register/react";

const PWAUpdater = () => {
  const {
    offlineReady: [, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      console.log("SW Registered: " + r);
      if (r) {
        // Check for updates every 3 hours
        setInterval(() => {
          console.log("Checking for SW update...");
          r.update();
        }, 3 * 60 * 60 * 1000); // 3 hours
      }
    },
    onRegisterError(error) {
      console.log("SW registration error", error);
    },
  });

  const close = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };

  if (!needRefresh) {
    // If it's just offline ready (first install), we don't need to annoy the user.
    // The requirement is: "The app should not prompt to update at the very first instance of the app."
    return null;
  }

  return (
    <div
      role="status"
      className="fixed z-50 inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] md:left-auto md:right-8 md:bottom-8 md:w-96 flex items-center gap-3 p-4 bg-gray-800 border border-gray-600 rounded-xl shadow-xl animate-fade-in"
    >
      <p className="flex-1 text-sm text-white">A new version is ready.</p>
      <button onClick={close} className="tap px-3 py-2 text-sm text-gray-300 hover:text-white">Later</button>
      <button
        onClick={() => updateServiceWorker(true)}
        className="tap px-4 py-2 text-sm font-medium bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors"
      >
        Update
      </button>
    </div>
  );
};

export default PWAUpdater;
