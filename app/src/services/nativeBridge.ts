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
