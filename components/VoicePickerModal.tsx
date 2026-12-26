"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, PhoneCall, Play, Square, X } from "lucide-react";
import {
  ACCENT_OPTIONS,
  VOICE_OPTIONS,
  getAccentOption,
  type VoiceAccentCode,
  type VoiceId,
  type VoicePrefs,
} from "@/lib/voicePrefs";

type VoicePickerModalProps = {
  open: boolean;
  prefs: VoicePrefs;
  previewKey: string | null;
  previewLoadingKey: string | null;
  onChange: (next: VoicePrefs) => void;
  onPreview: (voice: VoiceId, language: VoiceAccentCode) => void;
  onStopPreview: () => void;
  onClose: () => void;
  onStartSpeak: () => void;
};

export default function VoicePickerModal({
  open,
  prefs,
  previewKey,
  previewLoadingKey,
  onChange,
  onPreview,
  onStopPreview,
  onClose,
  onStartSpeak,
}: VoicePickerModalProps) {
  const onCloseRef = useRef(onClose);
  const onStopPreviewRef = useRef(onStopPreview);
  useEffect(() => {
    onCloseRef.current = onClose;
    onStopPreviewRef.current = onStopPreview;
  }, [onClose, onStopPreview]);

  useEffect(() => {
    if (!open) return;
    let pushedHistory = false;
    let closedByPop = false;
    try {
      window.history.pushState({ sbVoiceModal: true }, "");
      pushedHistory = true;
    } catch {
      // Ignore history restrictions
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onStopPreviewRef.current();
        onCloseRef.current();
      }
    };
    const onPopState = () => {
      closedByPop = true;
      onStopPreviewRef.current();
      onCloseRef.current();
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("popstate", onPopState);
      if (pushedHistory && !closedByPop) {
        try {
          if (window.history.state && (window.history.state as { sbVoiceModal?: boolean }).sbVoiceModal) {
            window.history.back();
          }
        } catch {
          // Ignore history back errors
        }
      }
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const activeAccent = getAccentOption(prefs.language);

  return createPortal(
    <div
      className="fixed inset-0 z-[9990] flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={() => {
        onStopPreview();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-picker-title"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-purple-400/25 bg-[#1a1033] text-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/25 sm:hidden" />

        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 id="voice-picker-title" className="text-base font-bold text-white">
              Voice &amp; Accent
            </h2>
            <p className="text-[11px] text-purple-200/75">
              Applies to both Speak calls and Listen playback
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onStopPreview();
              onClose();
            }}
            aria-label="Close voice settings"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-purple-200 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-300">
            Accent
          </p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {ACCENT_OPTIONS.map((opt) => {
              const selected = opt.code === prefs.language;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => { onStopPreview(); onChange({ ...prefs, language: opt.code }); }}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                    selected
                      ? "border-purple-300 bg-purple-600 text-white shadow-sm"
                      : "border-white/15 bg-white/5 text-purple-100 hover:bg-white/10"
                  }`}
                >
                  {opt.short}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-purple-200/80">{activeAccent.hint}</p>

          <p className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-purple-300">
            Voice
          </p>
          <div className="mt-2 space-y-2">
            {VOICE_OPTIONS.map((v) => {
              const selected = v.id === prefs.voice;
              const rowPreviewKey = `preview:${v.id}:${prefs.language}`;
              const isPlaying = previewKey === rowPreviewKey;
              const isLoading = previewLoadingKey === rowPreviewKey;
              return (
                <div
                  key={v.id}
                  className={`flex min-h-[50px] items-center gap-2 rounded-xl border px-3 py-2 transition ${
                    selected
                      ? "border-purple-300 bg-purple-500/20"
                      : "border-white/10 bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onChange({ ...prefs, voice: v.id })}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? "border-purple-300 bg-purple-500 text-white"
                          : "border-white/30 bg-transparent"
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-white">
                        {v.label}
                      </span>
                      <span className="block truncate text-[11px] text-purple-200/75">
                        {v.trait} &middot; {v.gender}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      isPlaying || isLoading
                        ? onStopPreview()
                        : onPreview(v.id, prefs.language)
                    }
                    aria-label={isPlaying ? `Stop ${v.label} preview` : `Preview ${v.label}`}
                    title={isPlaying ? "Stop preview" : "Hear preview"}
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                      isPlaying || isLoading
                        ? "border-purple-300 bg-purple-600 text-white"
                        : "border-white/15 bg-white/10 text-purple-100 hover:bg-white/20"
                    }`}
                  >
                    {isLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isPlaying ? (
                      <Square className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5 border-t border-white/10 bg-[#140b29] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => {
              onStopPreview();
              onClose();
            }}
            className="h-10 flex-1 rounded-xl border border-white/20 bg-white/5 text-xs font-semibold text-purple-100 hover:bg-white/10"
          >
            Done
          </button>
          <button
            type="button"
            onClick={() => {
              onStopPreview();
              onStartSpeak();
            }}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-purple-600 text-xs font-semibold text-white hover:bg-purple-500"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            Start Speak
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
