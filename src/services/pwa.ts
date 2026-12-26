export const requestNotificationPermission = async (): Promise<NotificationPermission> => {
  if (!('Notification' in window)) {
    console.warn('Notifications not supported');
    return 'denied';
  }
  return await Notification.requestPermission();
};

export const requestClipboardPermission = async (): Promise<boolean> => {
  try {
    const result = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
    return result.state === 'granted' || result.state === 'prompt';
  } catch {
    return true; // Assume granted if query fails
  }
};

/** Never throws: an alert also goes out by email, and that must not stop here. */
export const sendPushNotification = (title: string, options?: NotificationOptions): void => {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const icon = '/AppImages/android/android-launchericon-192-192.png';
  const all = { icon, badge: icon, ...options };
  try {
    new Notification(title, all);
  } catch {
    // Chrome on Android allows only the service worker to show them
    navigator.serviceWorker?.getRegistration()
      .then((registration) => registration?.showNotification(title, all))
      .catch((error) => console.warn('The notification was not shown:', error));
  }
};

export const playSound = (frequency: number = 800, duration: number = 200) => {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = frequency;
    oscillator.type = 'sine';
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration / 1000);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + duration / 1000);
  } catch (error) {
    console.warn('Sound playback failed:', error);
  }
};

export const registerServiceWorker = async () => {
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js');
      console.log('Service Worker registered:', registration);
      return registration;
    } catch (error) {
      console.error('Service Worker registration failed:', error);
    }
  }
};
