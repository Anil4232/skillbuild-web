"use client";

import { useEffect, useState } from "react";
import { subscribeWakeup, warmUpBackend } from "@/lib/api";

export default function ServerWakeupBanner() {
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeWakeup(setWaking);
    warmUpBackend();
    return unsubscribe;
  }, []);

  if (!waking) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[100] max-w-sm rounded-xl border border-purple-400/40 bg-[#150e28]/95 backdrop-blur px-4 py-3 shadow-2xl"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400 animate-ping" />
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-purple-950">
            Waking up free backend server...
          </p>
          <p className="text-[11px] text-slate-500 leading-snug">
            First visit after 15 mins of inactivity takes ~30–45 seconds. Everything loads normally right after.
          </p>
        </div>
      </div>
    </div>
  );
}
