export const CAPACITOR_AUTH_REDIRECT = "com.skillbuild.app://auth/callback";

export type CapacitorListenerHandle = {
  remove: () => Promise<void> | void;
};

export type CapacitorBrowserPlugin = {
  open: (options: { url: string }) => Promise<void>;
  close?: () => Promise<void>;
};

export type CapacitorBackButtonEvent = {
  canGoBack?: boolean;
};

export type CapacitorAppPlugin = {
  addListener(
    eventName: "appUrlOpen",
    listener: (event: { url?: string }) => void
  ): Promise<CapacitorListenerHandle> | CapacitorListenerHandle;
  addListener(
    eventName: "backButton",
    listener: (event: CapacitorBackButtonEvent) => void
  ): Promise<CapacitorListenerHandle> | CapacitorListenerHandle;
  getLaunchUrl?: () => Promise<{ url?: string } | undefined>;
  minimizeApp?: () => Promise<void> | void;
  exitApp?: () => Promise<void> | void;
};

type CapacitorWindow = {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    isPluginAvailable?: (name: string) => boolean;
    Plugins?: {
      Browser?: CapacitorBrowserPlugin;
      App?: CapacitorAppPlugin;
    };
  };
};

export function getCapacitorAppPlugin(): CapacitorAppPlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  if (cap.isPluginAvailable && !cap.isPluginAvailable("App")) {
    return null;
  }
  return cap.Plugins?.App ?? null;
}

export function getCapacitorOAuthPlugins(): {
  browser: CapacitorBrowserPlugin;
  app: CapacitorAppPlugin;
} | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  if (
    cap.isPluginAvailable &&
    (!cap.isPluginAvailable("Browser") || !cap.isPluginAvailable("App"))
  ) {
    return null;
  }
  const browser = cap.Plugins?.Browser;
  const app = cap.Plugins?.App;
  if (!browser || !app) return null;
  return { browser, app };
}

export function parseOAuthCallbackParams(rawUrl: string): URLSearchParams {
  const merged = new URLSearchParams();
  const hashIdx = rawUrl.indexOf("#");
  const withoutHash = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;
  const hashPart = hashIdx >= 0 ? rawUrl.slice(hashIdx + 1) : "";
  const queryIdx = withoutHash.indexOf("?");
  const queryPart = queryIdx >= 0 ? withoutHash.slice(queryIdx + 1) : "";

  for (const part of [queryPart, hashPart]) {
    if (!part) continue;
    const sp = new URLSearchParams(part);
    sp.forEach((value, key) => merged.set(key, value));
  }
  return merged;
}
