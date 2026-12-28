import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export async function enterPlayerMode(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await StatusBar.hide();
  } catch {
    // Ignore on platforms/devices that don't support StatusBar hiding
  }
  try {
    await ScreenOrientation.lock({ orientation: 'landscape' });
  } catch {
    // Ignore if device refuses orientation lock
  }
}

export async function exitPlayerMode(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await ScreenOrientation.unlock();
  } catch {
    // ignore
  }
  try {
    await StatusBar.show();
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#006cb7' });
  } catch {
    // ignore
  }
}

/**
 * Register Android hardware back button listener.
 * Return `true` from handler to consume the event; return `false` to exit the app.
 */
export function registerAndroidBackHandler(handler: () => boolean): () => void {
  if (!isNativeApp()) return () => {};
  let removed = false;
  let handleRef: { remove: () => Promise<void> } | null = null;

  App.addListener('backButton', () => {
    const consumed = handler();
    if (!consumed) {
      App.exitApp().catch(() => {});
    }
  })
    .then((handle) => {
      if (removed) {
        handle.remove().catch(() => {});
      } else {
        handleRef = handle;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    handleRef?.remove().catch(() => {});
  };
}

/**
 * Prevent device screen from sleeping while using the Web app via Screen Wake Lock API.
 * (Android native APK uses WindowManager.FLAG_KEEP_SCREEN_ON in MainActivity.)
 */
export function enableKeepScreenAwake(): () => void {
  if (isNativeApp()) return () => {};
  const nav = navigator as Navigator & {
    wakeLock?: {
      request(type: 'screen'): Promise<{
        release(): Promise<void>;
        addEventListener?: (type: 'release', listener: () => void, options?: { once?: boolean }) => void;
      }>;
    };
  };
  if (!nav.wakeLock) return () => {};

  let active = true;
  let sentinel: {
    release(): Promise<void>;
    addEventListener?: (type: 'release', listener: () => void, options?: { once?: boolean }) => void;
  } | null = null;

  const acquire = async () => {
    if (!active || sentinel || document.visibilityState !== 'visible') return;
    try {
      const lock = await nav.wakeLock!.request('screen');
      if (!active) {
        lock.release().catch(() => {});
        return;
      }
      sentinel = lock;
      lock.addEventListener?.(
        'release',
        () => {
          if (sentinel === lock) sentinel = null;
        },
        { once: true },
      );
    } catch {
      // Browsers may reject if battery saver is active or before user gesture
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void acquire();
    } else {
      sentinel = null;
    }
  };

  const onFirstInteraction = () => {
    if (!sentinel) {
      void acquire();
    }
  };

  void acquire();
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pointerdown', onFirstInteraction, { passive: true });

  return () => {
    active = false;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pointerdown', onFirstInteraction);
    sentinel?.release().catch(() => {});
    sentinel = null;
  };
}
