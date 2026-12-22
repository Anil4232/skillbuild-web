"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Megaphone, X } from "lucide-react";

const DISMISSED_KEY = "skillbuild_dismissed_site_notice";

export default function SiteNoticeBanner() {
  const pathname = usePathname();
  const [notice, setNotice] = useState("");
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!baseUrl) return;

    let active = true;

    const fetchNotice = () => {
      fetch(`${baseUrl}/system/status`, { method: "GET", cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active) return;
          const text =
            typeof data?.site_notice === "string" ? data.site_notice.trim() : "";
          setNotice(text);
          if (!text) {
            setDismissed(false);
            return;
          }
          try {
            const lastDismissed =
              window.sessionStorage.getItem(DISMISSED_KEY) || "";
            setDismissed(lastDismissed === text);
          } catch {
            setDismissed(false);
          }
        })
        .catch(() => {
          // Fail silently so network hiccups never block the UI
        });
    };

    fetchNotice();
    window.addEventListener("focus", fetchNotice);
    return () => {
      active = false;
      window.removeEventListener("focus", fetchNotice);
    };
  }, [pathname]);

  if (!notice || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISSED_KEY, notice);
    } catch {
      // Ignore storage errors in restricted browsers
    }
  };

  return (
    <div
      role="status"
      className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-purple-50/95 px-4 py-3 text-sm text-[#3b0764] shadow-2xs"
    >
      <div className="flex items-center gap-2.5">
        <Megaphone className="h-4 w-4 shrink-0 text-[#5b21b6]" />
        <p className="font-medium leading-snug">{notice}</p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss notice"
        className="rounded-lg p-1 text-purple-700 transition hover:bg-purple-100 hover:text-[#5b21b6]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
