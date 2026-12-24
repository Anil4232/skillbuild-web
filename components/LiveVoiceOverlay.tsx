"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleGenAI, InteractionWebRTCTransport } from "@google/genai";
import { Award, Loader2, Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import { api } from "@/lib/api";

export type LiveTurn = {
  role: "user" | "assistant";
  content: string;
};

type CaptionRow = {
  id: string;
  role: "user" | "assistant";
  text: string;
  interim: string;
  done: boolean;
};

type CallStatus = "connecting" | "listening" | "speaking" | "reconnecting" | "saving" | "error";

interface LiveVoiceOverlayProps {
  mode: "conversation" | "gd" | "viva" | "polisher";
  modeTitle: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  languageHint: string;
  existingSessionId?: string | null;
  recentContext?: LiveTurn[];
  onClose: () => void;
  onSaved: (payload: {
    session: Record<string, unknown>;
    messages: Record<string, unknown>[];
    shouldScore: boolean;
  }) => void;
}

type LiveSessionLike = {
  transport?: {
    setAudioEnabled?: (enabled: boolean) => void;
  };
  receive: () => AsyncIterable<unknown>;
  complete?: () => Promise<void>;
  detach?: () => void;
};

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function mergeCaptionTurns(rows: CaptionRow[]): LiveTurn[] {
  const out: LiveTurn[] = [];
  for (const r of rows) {
    const combined = `${r.text}${r.interim ? (r.text ? " " : "") + r.interim : ""}`
      .replace(/\s+/g, " ")
      .trim();
    if (!combined) continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === r.role) {
      prev.content = `${prev.content} ${combined}`.trim();
    } else {
      out.push({ role: r.role, content: combined });
    }
  }
  return out;
}

async function readDetail(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string" && data.detail.trim()) {
      return data.detail.trim();
    }
  } catch {
    // Ignore non-JSON body
  }
  return fallback;
}

export default function LiveVoiceOverlay({
  mode,
  modeTitle,
  difficulty,
  languageHint,
  existingSessionId,
  recentContext,
  onClose,
  onSaved,
}: LiveVoiceOverlayProps) {
  const [status, setStatus] = useState<CallStatus>("connecting");
  const [muted, setMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [captions, setCaptions] = useState<CaptionRow[]>([]);

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<LiveSessionLike | null>(null);
  const captionsRef = useRef<CaptionRow[]>([]);
  const endingRef = useRef(false);
  const startedRef = useRef(false);
  const mutedRef = useRef(false);
  const interactionIdRef = useRef<string | null>(null);
  const authTokenRef = useRef<string | null>(null);

  useEffect(() => {
    captionsRef.current = captions;
  }, [captions]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Call duration timer while connected
  useEffect(() => {
    if (status === "connecting" || status === "error" || status === "saving") return;
    const id = window.setInterval(() => setElapsedSec((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const stopTracks = useCallback(() => {
    const stream = mediaStreamRef.current;
    mediaStreamRef.current = null;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
  }, []);

  const connectWebRtc = useCallback(async () => {
    const interactionId = interactionIdRef.current;
    const authToken = authTokenRef.current;
    const stream = mediaStreamRef.current;
    const audioEl = remoteAudioRef.current;
    if (!interactionId || !authToken || !stream || !audioEl) return;

    const clientAi = new GoogleGenAI({
      apiKey: authToken,
      apiVersion: "v1beta",
    });

    const transport = new InteractionWebRTCTransport({
      mediaStream: stream,
      audioElement: audioEl,
    });

    const session = (await clientAi.interactions.connect(
      interactionId,
      { transport, api_version: "v1beta" },
      { timeout_ms: 30_000 }
    )) as unknown as LiveSessionLike;

    sessionRef.current = session;
    session.transport?.setAudioEnabled?.(!mutedRef.current);
    audioEl.play().catch(() => {});
    setStatus("listening");

    let needsReconnect = false;

    for await (const rawEvent of session.receive()) {
      if (endingRef.current) break;
      const ev = rawEvent as Record<string, unknown>;
      const eventType = typeof ev?.event_type === "string" ? ev.event_type : "";

      if (eventType === "output.transcript.start") {
        const tid = String(ev.transcript_id || `t-${Date.now()}`);
        const role: "user" | "assistant" =
          ev.source === "user" ? "user" : "assistant";
        if (role === "assistant") setStatus("speaking");
        setCaptions((prev) => {
          if (prev.some((c) => c.id === tid)) return prev;
          return [...prev, { id: tid, role, text: "", interim: "", done: false }];
        });
      } else if (eventType === "output.transcript.delta") {
        const tid = String(ev.transcript_id || "");
        const role: "user" | "assistant" =
          ev.source === "user" ? "user" : "assistant";
        const text = typeof ev.text === "string" ? ev.text : "";
        const isInterim = ev.transcription_type === "interim";
        if (!tid || !text) continue;
        if (role === "assistant") setStatus("speaking");
        setCaptions((prev) => {
          const exists = prev.some((c) => c.id === tid);
          if (!exists) {
            return [
              ...prev,
              {
                id: tid,
                role,
                text: isInterim ? "" : text,
                interim: isInterim ? text : "",
                done: false,
              },
            ];
          }
          return prev.map((c) => {
            if (c.id !== tid) return c;
            if (isInterim) {
              return { ...c, interim: text };
            }
            return { ...c, text: `${c.text}${text}`, interim: "" };
          });
        });
      } else if (eventType === "output.transcript.stop") {
        const tid = String(ev.transcript_id || "");
        if (!tid) continue;
        setCaptions((prev) =>
          prev.map((c) => (c.id === tid ? { ...c, interim: "", done: true } : c))
        );
      } else if (eventType === "output.interrupted") {
        setStatus("listening");
        setCaptions((prev) =>
          prev.map((c) =>
            c.role === "assistant" && !c.done ? { ...c, interim: "", done: true } : c
          )
        );
      } else if (eventType === "interaction.status_update") {
        const nextSt = ev.status;
        if (nextSt === "idle") {
          setStatus("listening");
        } else if (nextSt === "in_progress") {
          setStatus((curr) => (curr === "listening" ? "speaking" : curr));
        }
      } else if (eventType === "interaction.requires_reconnection") {
        needsReconnect = true;
        break;
      } else if (eventType === "error") {
        const errObj = ev.error as Record<string, unknown> | undefined;
        const msg =
          typeof errObj?.message === "string"
            ? errObj.message
            : "Live voice connection encountered an error.";
        if (!endingRef.current) {
          setErrorMsg(msg);
          setStatus("error");
        }
        break;
      }
    }

    if (needsReconnect && !endingRef.current) {
      setStatus("reconnecting");
      try {
        session.detach?.();
      } catch {
        // Ignore detach errors
      }
      sessionRef.current = null;
      await connectWebRtc();
    }
  }, []);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const boot = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("Microphone access requires HTTPS and a supported mobile or desktop browser.");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (endingRef.current) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        mediaStreamRef.current = stream;

        const tokenRes = await api("/communication/live-token", {
          method: "POST",
          body: JSON.stringify({
            mode,
            difficulty,
            language_hint: languageHint,
            recent_context: recentContext?.slice(-6) ?? [],
          }),
        });
        if (!tokenRes.ok) {
          throw new Error(
            await readDetail(tokenRes, `Could not start Live Call (${tokenRes.status})`)
          );
        }
        const tokenData = await tokenRes.json();
        interactionIdRef.current = String(tokenData.interaction_id || "");
        authTokenRef.current = String(tokenData.auth_token || "");
        if (!interactionIdRef.current || !authTokenRef.current) {
          throw new Error("Server did not return a valid live voice token.");
        }

        await connectWebRtc();
      } catch (e) {
        if (endingRef.current) return;
        stopTracks();
        const raw = e instanceof Error ? e.message : "Could not connect live call.";
        setErrorMsg(
          /NotAllowedError|Permission denied/i.test(raw)
            ? "Microphone permission was blocked. Allow mic access in browser settings and try again."
            : raw
        );
        setStatus("error");
      }
    };

    void boot();

    return () => {
      endingRef.current = true;
      const active = sessionRef.current;
      sessionRef.current = null;
      if (active) {
        try {
          active.detach?.();
        } catch {
          // Ignore cleanup errors
        }
      }
      stopTracks();
    };
  }, [connectWebRtc, difficulty, languageHint, mode, recentContext, stopTracks]);

  const toggleMute = () => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    sessionRef.current?.transport?.setAudioEnabled?.(!next);
    if (!next && status === "listening") {
      setStatus("listening");
    }
  };

  const hangUp = async (shouldScore: boolean) => {
    if (endingRef.current) return;
    endingRef.current = true;
    setStatus("saving");

    const active = sessionRef.current;
    sessionRef.current = null;
    if (active) {
      try {
        await Promise.race([
          active.complete?.() ?? Promise.resolve(),
          new Promise((resolve) => window.setTimeout(resolve, 1500)),
        ]);
      } catch {
        try {
          active.detach?.();
        } catch {
          // Ignore detach error
        }
      }
    }
    stopTracks();

    const turns = mergeCaptionTurns(captionsRef.current);
    const hasUserTurn = turns.some((t) => t.role === "user");
    if (turns.length === 0) {
      onClose();
      return;
    }

    try {
      const saveRes = await api("/communication/live-save", {
        method: "POST",
        body: JSON.stringify({
          mode,
          difficulty,
          language_hint: languageHint,
          session_id: existingSessionId || null,
          turns,
        }),
      });
      if (!saveRes.ok) {
        onClose();
        return;
      }
      const data = await saveRes.json();
      onSaved({
        session: data.session,
        messages: Array.isArray(data.messages) ? data.messages : [],
        shouldScore: shouldScore && hasUserTurn,
      });
    } catch {
      onClose();
    }
  };

  const visibleCaptions = captions.slice(-4);
  const statusLabel =
    status === "connecting"
      ? "Connecting live call..."
      : status === "reconnecting"
      ? "Reconnecting..."
      : status === "saving"
      ? "Saving conversation..."
      : status === "speaking"
      ? "Coach speaking (interrupt anytime)"
      : muted
      ? "Microphone muted"
      : "Listening ? just start talking";

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-b from-[#1e1136] via-[#2e1754] to-[#120a24] px-5 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] text-white">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Top Call Header */}
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-purple-100">
          Live Voice &middot; {modeTitle}
        </span>
        <p className="mt-2 font-mono text-sm text-purple-200/80">
          {status === "connecting" || status === "error" ? "\u2014:\u2014" : formatDuration(elapsedSec)}
        </p>
      </div>

      {/* Center Animated Voice Orb + Rolling Live Captions */}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-8">
        <div className="relative flex h-36 w-36 items-center justify-center">
          {(status === "speaking" || (status === "listening" && !muted)) && (
            <span
              className={`absolute inset-0 rounded-full opacity-35 ${
                status === "speaking"
                  ? "animate-ping bg-fuchsia-400"
                  : "animate-pulse bg-purple-400"
              }`}
            />
          )}
          <div
            className={`relative flex h-28 w-28 items-center justify-center rounded-full shadow-2xl transition-transform duration-300 ${
              status === "error"
                ? "bg-red-500/80"
                : status === "speaking"
                ? "scale-105 bg-gradient-to-br from-fuchsia-400 via-purple-500 to-indigo-500"
                : muted
                ? "bg-slate-600/80"
                : "bg-gradient-to-br from-purple-400 via-violet-600 to-indigo-600"
            }`}
          >
            {status === "connecting" || status === "reconnecting" || status === "saving" ? (
              <Loader2 className="h-10 w-10 animate-spin text-white" />
            ) : status === "speaking" ? (
              <Volume2 className="h-10 w-10 text-white" />
            ) : muted ? (
              <MicOff className="h-10 w-10 text-white" />
            ) : (
              <Mic className="h-10 w-10 text-white" />
            )}
          </div>
        </div>

        <div className="w-full space-y-2 text-center">
          <p className="text-sm font-semibold text-purple-100">{statusLabel}</p>

          {status === "error" ? (
            <div className="mx-auto max-w-sm rounded-2xl border border-red-300/40 bg-red-950/60 px-4 py-3 text-xs leading-relaxed text-red-100">
              {errorMsg}
            </div>
          ) : (
            <div className="mx-auto min-h-[96px] max-w-md space-y-2 px-2">
              {visibleCaptions.length === 0 && status === "listening" && (
                <p className="text-xs text-purple-200/75">
                  Say &ldquo;Hi&rdquo; or start speaking naturally. No buttons needed.
                </p>
              )}
              {visibleCaptions.map((c) => (
                <p
                  key={c.id}
                  className={`text-sm leading-snug ${
                    c.role === "user" ? "text-purple-200" : "font-medium text-white"
                  }`}
                >
                  <span className="mr-1.5 text-[11px] font-bold uppercase tracking-wide opacity-70">
                    {c.role === "user" ? "You:" : "Coach:"}
                  </span>
                  <span>{c.text}</span>
                  {c.interim && <span className="italic opacity-65"> {c.interim}</span>}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Call Controls */}
      <div className="mx-auto flex w-full max-w-sm items-center justify-center gap-4">
        {status === "error" ? (
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#2e1754] shadow-lg transition hover:bg-purple-50"
          >
            Back to Chat
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMute}
              disabled={status === "connecting" || status === "saving"}
              aria-label={muted ? "Unmute microphone" : "Mute microphone"}
              className={`flex h-14 w-14 items-center justify-center rounded-full border transition disabled:opacity-45 ${
                muted
                  ? "border-white/20 bg-white text-[#1e1136]"
                  : "border-white/25 bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
            </button>

            <button
              type="button"
              onClick={() => void hangUp(false)}
              disabled={status === "saving"}
              aria-label="End call"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-xl transition hover:bg-red-700 disabled:opacity-50"
            >
              <PhoneOff className="h-7 w-7" />
            </button>

            <button
              type="button"
              onClick={() => void hangUp(true)}
              disabled={status === "saving" || !captions.some((c) => c.role === "user")}
              aria-label="End call and score"
              title="End & Score"
              className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-300/40 bg-emerald-600/90 text-white transition hover:bg-emerald-600 disabled:opacity-35"
            >
              <Award className="h-6 w-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
