"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

type ExportDataModalProps = {
  open: boolean;
  loading: boolean;
  error: string;
  data: unknown;
  onClose: () => void;
};

const ACRONYMS: Record<string, string> = {
  id: "ID",
  ai: "AI",
  api: "API",
  url: "URL",
  ui: "UI",
  pdf: "PDF",
  mcq: "MCQ",
};

function formatLabel(key: string): string {
  const cleaned = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!cleaned) return "Item";
  return cleaned
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      if (ACRONYMS[lower]) return ACRONYMS[lower];
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function isIsoDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(
    value
  );
}

function formatScalar(value: unknown): string {
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "None";
    if (isIsoDateString(trimmed)) {
      const parsed = new Date(trimmed);
      if (!Number.isNaN(parsed.getTime())) {
        const opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" };
        if (trimmed.includes("T") || trimmed.includes(" ")) {
          opts.timeStyle = "short";
        }
        return parsed.toLocaleString(undefined, opts);
      }
    }
    return trimmed;
  }
  return String(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatObject(obj: Record<string, unknown>, indent = ""): string[] {
  const entries = Object.entries(obj);
  if (entries.length === 0) return [`${indent}None`];
  const out: string[] = [];
  for (const [key, val] of entries) {
    const label = formatLabel(key);
    if (Array.isArray(val)) {
      if (val.length === 0) {
        out.push(`${indent}${label}: None`);
      } else {
        out.push(`${indent}${label}:`);
        out.push(...formatValue(val, `${indent}  `));
      }
    } else if (isPlainObject(val)) {
      if (Object.keys(val).length === 0) {
        out.push(`${indent}${label}: None`);
      } else {
        out.push(`${indent}${label}:`);
        out.push(...formatObject(val, `${indent}  `));
      }
    } else {
      out.push(`${indent}${label}: ${formatScalar(val)}`);
    }
  }
  return out;
}

function formatValue(value: unknown, indent = ""): string[] {
  if (value === null || value === undefined) return [`${indent}None`];
  if (Array.isArray(value)) {
    if (value.length === 0) return [`${indent}None`];
    const out: string[] = [];
    value.forEach((item, idx) => {
      if (isPlainObject(item)) {
        out.push(`${indent}${idx + 1}.`);
        out.push(...formatObject(item, `${indent}   `));
      } else if (Array.isArray(item)) {
        out.push(`${indent}${idx + 1}.`);
        out.push(...formatValue(item, `${indent}   `));
      } else {
        out.push(`${indent}- ${formatScalar(item)}`);
      }
    });
    return out;
  }
  if (isPlainObject(value)) {
    return formatObject(value, indent);
  }
  return [`${indent}${formatScalar(value)}`];
}

export function formatExportToPlainText(data: unknown): string {
  if (data === null || data === undefined) {
    return "No data found for your account.";
  }
  if (typeof data === "string") {
    return data.trim() || "No data found for your account.";
  }
  if (isPlainObject(data)) {
    const entries = Object.entries(data);
    if (entries.length === 0) return "No data found for your account.";
    const sections: string[] = [];
    for (const [key, val] of entries) {
      const heading = formatLabel(key).toUpperCase();
      const underline = "-".repeat(heading.length);
      if (isPlainObject(val) || Array.isArray(val)) {
        sections.push([heading, underline, ...formatValue(val, "")].join("\n"));
      } else {
        sections.push([heading, underline, formatScalar(val)].join("\n"));
      }
    }
    return sections.join("\n\n");
  }
  return formatValue(data, "").join("\n");
}

export default function ExportDataModal({
  open,
  loading,
  error,
  data,
  onClose,
}: ExportDataModalProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle"
  );

  const plainText = useMemo(() => {
    if (loading || error || data === null) return "";
    return formatExportToPlainText(data);
  }, [loading, error, data]);

  useEffect(() => {
    if (!open) {
      setCopyStatus("idle");
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  async function handleCopy() {
    if (!plainText) return;
    try {
      await navigator.clipboard.writeText(plainText);
      setCopyStatus("copied");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = plainText;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, plainText.length);
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        setCopyStatus(ok ? "copied" : "failed");
      } catch {
        setCopyStatus("failed");
      }
    }
    setTimeout(() => setCopyStatus("idle"), 2000);
  }

  // Render on document.body only in the browser so the modal escapes AppShell's layering
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-data-title"
    >
      <div
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-purple-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-purple-100 px-5 py-4">
          <div>
            <h2
              id="export-data-title"
              className="text-base font-bold text-[#140d29]"
            >
              Your SkillBuild Data
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Read-only plain-text copy of your account data
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exported data"
            className="rounded-lg px-2 py-1 text-lg leading-none text-slate-500 hover:bg-purple-50 hover:text-slate-900"
          >
            &times;
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#faf8ff] px-5 py-4">
          {loading ? (
            <p className="text-xs text-slate-600">Loading your data...</p>
          ) : error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </p>
          ) : (
            <div className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-800">
              {plainText}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-purple-100 bg-white px-5 py-3">
          {!loading && !error && plainText && (
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-lg bg-purple-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-purple-500"
            >
              {copyStatus === "copied"
                ? "Copied!"
                : copyStatus === "failed"
                ? "Copy failed"
                : "Copy"}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-purple-200 px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-purple-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
