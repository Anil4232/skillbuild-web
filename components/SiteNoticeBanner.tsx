"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Megaphone, X } from "lucide-react";

const DISMISSED_KEY = "skillbuild_dismissed_site_notice";
let cachedNotice: { text: string; fetchedAt: number } | null = null;

export default function SiteNoticeBanner() {
  const pathname = usePathname();
  const [notice, setNotice] = useState("");
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!baseUrl) return;

    let active = true;
    const isFresh =
      cachedNotice !== null &&
      pathname !== "/admin" &&
      Date.now() - cachedNotice.fetchedAt < 30_000;

    const applyNotice = (text: string) => {
      if (!active) return;
      const trimmed = text.trim();
      setNotice(trimmed);
      if (!trimmed) {
        setDismissed(false);
        return;
      }
      try {
        const lastDismissed = window.sessionStorage.getItem(DISMISSED_KEY) || "";
        setDismissed(lastDismissed === trimmed);
      } catch {
        setDismissed(false);
      }
    };

    if (isFresh && cachedNotice) {
      Promise.resolve(cachedNotice.text).then(applyNotice);
      return () => {
        active = false;
      };
    }

    fetch(`${baseUrl}/system/status`, { method: "GET", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const text = typeof data?.site_notice === "string" ? data.site_notice.trim() : "";
        cachedNotice = { text, fetchedAt: Date.now() };
        applyNotice(text);
      })
      .catch(() => {
        // Fail silently so a cold-start or network hiccup never blocks the UI
      });

    return () => {
      active = false;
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
