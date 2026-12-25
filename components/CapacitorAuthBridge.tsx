"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/api";
import {
  CAPACITOR_AUTH_REDIRECT,
  getCapacitorAppPlugin,
  getCapacitorOAuthPlugins,
  parseOAuthCallbackParams,
  type CapacitorBackButtonEvent,
  type CapacitorListenerHandle,
} from "../lib/capacitorAuth";

const HANDLED_AUTH_URL_KEY = "skillbuild_cap_auth_handled";

export default function CapacitorAuthBridge() {
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let urlListenerHandle: CapacitorListenerHandle | null = null;
    let backListenerHandle: CapacitorListenerHandle | null = null;

    // 1. Handle Android system back button / back gesture
    try {
      const appPlugin = getCapacitorAppPlugin();
      if (appPlugin && typeof appPlugin.addListener === "function") {
        const tryExitApp = () => {
          try {
            if (typeof appPlugin.exitApp === "function") {
              void Promise.resolve(appPlugin.exitApp()).catch(() => {});
            }
          } catch {
            // Ignore exit errors
          }
        };

        const leaveApp = () => {
          if (typeof appPlugin.minimizeApp === "function") {
            try {
              void Promise.resolve(appPlugin.minimizeApp()).catch(() => {
                tryExitApp();
              });
              return;
            } catch {
              tryExitApp();
              return;
            }
          }
          tryExitApp();
        };

        const handleBackButton = (event?: CapacitorBackButtonEvent) => {
          // Close any open modal dialog (Privacy Conditions / Export data) first
          const openDialog = document.querySelector('[role="dialog"][aria-modal="true"]');
          if (openDialog) {
            window.dispatchEvent(
              new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
            );
            return;
          }

          const pathname = window.location.pathname;
          if (pathname === "/" || pathname === "") {
            leaveApp();
            return;
          }

          if (event?.canGoBack) {
            window.history.back();
          } else {
            leaveApp();
          }
        };

        const backResult = appPlugin.addListener("backButton", handleBackButton);
        Promise.resolve(backResult)
          .then((handle) => {
            if (!handle || typeof handle.remove !== "function") return;
            if (!active) {
              void Promise.resolve(handle.remove()).catch(() => {});
            } else {
              backListenerHandle = handle;
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error("CapacitorAuthBridge backButton init error:", err);
    }

    // 2. Handle Google OAuth deep-link callback
    try {
      const plugins = getCapacitorOAuthPlugins();
      if (plugins) {
        const handleUrl = async (rawUrl?: string) => {
          if (!rawUrl || !rawUrl.toLowerCase().startsWith(CAPACITOR_AUTH_REDIRECT)) {
            return;
          }
          try {
            if (window.sessionStorage.getItem(HANDLED_AUTH_URL_KEY) === rawUrl) {
              return;
            }
            window.sessionStorage.setItem(HANDLED_AUTH_URL_KEY, rawUrl);
          } catch {
            // Proceed even if sessionStorage is unavailable
          }

          try {
            await plugins.browser.close?.();
          } catch {
            // Android Custom Tabs may ignore programmatic close
          }

          const params = parseOAuthCallbackParams(rawUrl);
          const errMsg = params.get("error_description") || params.get("error");
          if (errMsg) {
            if (active) setAuthError(errMsg);
            return;
          }

          const accessToken = params.get("access_token");
          const refreshToken = params.get("refresh_token");
          const code = params.get("code");

          try {
            if (accessToken && refreshToken) {
              const { error } = await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });
              if (error) throw error;
              window.location.replace("/");
            } else if (code) {
              const { error } = await supabase.auth.exchangeCodeForSession(code);
              if (error) throw error;
              window.location.replace("/");
            }
          } catch (err) {
            if (active) {
              setAuthError(
                err instanceof Error ? err.message : "Could not complete Google sign-in."
              );
            }
          }
        };

        if (typeof plugins.app.addListener === "function") {
          const listenerResult = plugins.app.addListener("appUrlOpen", (event) => {
            void handleUrl(event?.url);
          });
          Promise.resolve(listenerResult)
            .then((handle) => {
              if (!handle || typeof handle.remove !== "function") return;
              if (!active) {
                void Promise.resolve(handle.remove()).catch(() => {});
              } else {
                urlListenerHandle = handle;
              }
            })
            .catch(() => {});
        }

        if (typeof plugins.app.getLaunchUrl === "function") {
          Promise.resolve(plugins.app.getLaunchUrl())
            .then((result) => {
              if (result?.url) void handleUrl(result.url);
            })
            .catch(() => {});
        }
      }
    } catch (err) {
      console.error("CapacitorAuthBridge auth init error:", err);
    }

    return () => {
      active = false;
      for (const handle of [urlListenerHandle, backListenerHandle]) {
        if (!handle) continue;
        try {
          void Promise.resolve(handle.remove()).catch(() => {});
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  if (!authError) return null;

  return (
    <div className="fixed inset-x-4 bottom-4 z-[9999] flex items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-lg">
      <span>{authError}</span>
      <button
        type="button"
        onClick={() => setAuthError(null)}
        className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
      >
        Dismiss
      </button>
    </div>
  );
}
