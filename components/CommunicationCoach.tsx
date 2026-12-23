"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Lightbulb,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import { api } from "@/lib/api";

type CommMode = "conversation" | "gd" | "viva" | "polisher";
type Difficulty = "beginner" | "intermediate" | "advanced";
type LangHint = "en" | "te" | "hi" | "en-te";

type PresetGroup = {
  mode: CommMode;
  title: string;
  subtitle: string;
  scenarios: string[];
};

type FillerHit = {
  word: string;
  count: number;
};

type TurnFeedback = {
  is_clean?: boolean;
  better_version?: string;
  key_fix?: string;
  vocab_upgrade?: string;
  helper_hint?: string;
  fillers_found?: FillerHit[];
};

type CommMessage = {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  correction_json?: TurnFeedback | null;
  word_count?: number;
  wpm?: number | null;
  filler_count?: number;
  provider?: string | null;
  model?: string | null;
  created_at?: string;
};

type Scorecard = {
  overall_score: number;
  scores: {
    grammar: number;
    fluency: number;
    vocabulary: number;
    structure: number;
  };
  summary: string;
  strengths: string[];
  improvements: string[];
  top_rewrites: {
    said: string;
    better: string;
    why: string;
  }[];
  next_drill: string;
  stats?: {
    turns: number;
    total_words: number;
    avg_wpm: number | null;
    total_fillers: number;
  };
  provider?: string;
  model?: string;
};

type CommSession = {
  id: string;
  mode: CommMode;
  scenario: string;
  difficulty: Difficulty;
  language_hint: string;
  status: "active" | "completed";
  overall_score?: number | null;
  feedback_json?: Scorecard | null;
  created_at?: string;
  completed_at?: string | null;
};

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultItem;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const FALLBACK_PRESETS: PresetGroup[] = [
  {
    mode: "conversation",
    title: "AI Conversation Practice",
    subtitle: "Natural back-and-forth speaking with gentle real-time phrasing tips.",
    scenarios: [
      "Introducing yourself on the first day of a tech internship",
      "Discussing a project deadline with a professor",
      "Collaborating with teammates during a 24-hour hackathon",
      "Networking with a senior software engineer at a tech meetup",
    ],
  },
  {
    mode: "gd",
    title: "Group Discussion (GD)",
    subtitle: "State your view, defend it with examples, and respond to counterarguments.",
    scenarios: [
      "Will AI tools replace entry-level software engineers?",
      "Remote work vs. office work for fresh graduates",
      "Open-source AI models vs. closed commercial models",
      "Should practical projects carry more weight than semester exams?",
    ],
  },
  {
    mode: "viva",
    title: "Viva, Pitch & Self-Intro",
    subtitle: "Practice structured speaking for placements, seminars, and project demos.",
    scenarios: [
      "Tell me about yourself (90-second placement self-introduction)",
      "Walk me through your best technical project and your exact role",
      "Explain Machine Learning vs. Deep Learning in simple terms",
      "Defend your architecture choices during a lab viva",
    ],
  },
  {
    mode: "polisher",
    title: "Grammar & Sentence Polisher",
    subtitle: "Turn rough thoughts into clear, natural, professional English.",
    scenarios: [
      "Daily spoken English sentences",
      "Interview answers and self-introductions",
      "Professional emails and LinkedIn messages",
      "Technical explanations for viva and presentations",
    ],
  },
];

const MODE_META: Record<CommMode, { label: string; badge: string }> = {
  conversation: { label: "Conversation", badge: "Fluency" },
  gd: { label: "Group Discussion", badge: "GD" },
  viva: { label: "Viva & Pitch", badge: "Structured" },
  polisher: { label: "Sentence Polisher", badge: "Grammar" },
};

const STRUCTURE_HINTS: Record<CommMode, { title: string; steps: string[] }> = {
  conversation: {
    title: "3-Step Natural Reply",
    steps: [
      "Direct answer: respond clearly to the other person first.",
      "One detail: add a brief example, reason, or experience.",
      "Pass it back: end with a short question to keep the dialogue flowing.",
    ],
  },
  gd: {
    title: "PREP Framework for Group Discussions",
    steps: [
      "Point: state your stance clearly (e.g., 'I partially agree because...').",
      "Reason: give one logical reason behind your view.",
      "Example: cite a real industry, college, or tech example.",
      "Point wrap-up: tie it back in one short closing line.",
    ],
  },
  viva: {
    title: "Clear Viva & Project Pitch Structure",
    steps: [
      "Headline: define the concept or project goal in 1 crisp sentence.",
      "Core mechanics / Your role: explain the 2 most important technical steps you built or used.",
      "Outcome or trade-off: mention one limitation, challenge, or measurable result.",
    ],
  },
  polisher: {
    title: "How to Get the Best Rewrite",
    steps: [
      "Speak or type your rough thought naturally without worrying about grammar.",
      "Include context if helpful (e.g., 'In an email to my professor: ...').",
      "Click Listen on the Better phrasing tip and repeat it aloud once.",
    ],
  },
};

const LANG_OPTIONS: { code: LangHint; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "en-te", label: "EN+TE" },
  { code: "te", label: "TE" },
  { code: "hi", label: "HI" },
];

function normalizeLangHint(val?: string | null): LangHint {
  if (val === "te" || val === "hi" || val === "en-te") return val;
  return "en";
}

function ModeIcon({ mode, className = "h-5 w-5" }: { mode: CommMode; className?: string }) {
  if (mode === "gd") return <Users className={className}/>;
  if (mode === "viva") return <Mic className={className}/>;
  if (mode === "polisher") return <Wand2 className={className}/>;
  return <MessageSquare className={className}/>;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "\u2014";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "\u2014";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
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

export default function CommunicationCoach() {
  const [presets, setPresets] = useState<PresetGroup[]>(FALLBACK_PRESETS);
  const [sessions, setSessions] = useState<CommSession[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  // Setup state
  const [selectedMode, setSelectedMode] = useState<CommMode>("conversation");
  const [selectedScenario, setSelectedScenario] = useState(FALLBACK_PRESETS[0].scenarios[0]);
  const [customScenario, setCustomScenario] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("intermediate");
  const [languageHint, setLanguageHint] = useState<LangHint>("en");

  // Active session state
  const [activeSession, setActiveSession] = useState<CommSession | null>(null);
  const [activeLangHint, setActiveLangHint] = useState<LangHint>("en");
  const [messages, setMessages] = useState<CommMessage[]>([]);
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showHintCard, setShowHintCard] = useState(false);

  // Composer & Voice state
  const [draft, setDraft] = useState("");
  const [interimText, setInterimText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  // Busy & feedback banners
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseDraftRef = useRef<string>("");
  const recordStartRef = useRef<number | null>(null);
  const recordedDurationRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Detect browser voice capabilities and saved AppShell language
  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    setTtsSupported("speechSynthesis" in window);

    const savedLang = window.localStorage.getItem("sb_lang");
    if (
      savedLang === "en" ||
      savedLang === "te" ||
      savedLang === "hi" ||
      savedLang === "en-te"
    ) {
      setLanguageHint(savedLang);
    }

    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors on unmount
      }
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakText = useCallback(
    (text: string, msgId: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const cleaned = text.trim();
      if (!cleaned) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = "en-US";
      utter.rate = speechRate;
      utter.onend = () => setSpeakingMsgId(null);
      utter.onerror = () => setSpeakingMsgId(null);
      setSpeakingMsgId(msgId);
      window.speechSynthesis.speak(utter);
    },
    [speechRate]
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
  }, []);

  const loadLobbyData = useCallback(async () => {
    setLoadingInit(true);
    setError("");
    try {
      const [presetsRes, sessRes] = await Promise.all([
        api("/communication/presets"),
        api("/communication/sessions?limit=20"),
      ]);
      if (presetsRes.ok) {
        const pJson = await presetsRes.json();
        if (Array.isArray(pJson.presets) && pJson.presets.length > 0) {
          setPresets(pJson.presets);
        }
      }
      if (sessRes.ok) {
        const sJson = await sessRes.json();
        setSessions(sJson.sessions ?? []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load communication workspace.");
    } finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    loadLobbyData();
  }, [loadLobbyData]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busyKey]);

  const activePreset = useMemo(
    () => presets.find((p) => p.mode === selectedMode) ?? presets[0],
    [presets, selectedMode]
  );

  const lobbyStats = useMemo(() => {
    const scored = sessions.filter(
      (s) => s.status === "completed" && typeof s.overall_score === "number"
    );
    const total = sessions.length;
    const completed = scored.length;
    if (completed === 0) {
      return { total, completed: 0, avgScore: null as number | null, bestScore: null as number | null };
    }
    const vals = scored.map((s) => s.overall_score as number);
    const avgScore = Math.round(vals.reduce((acc, v) => acc + v, 0) / vals.length);
    const bestScore = Math.max(...vals);
    return { total, completed, avgScore, bestScore };
  }, [sessions]);

  const handleModeChange = (mode: CommMode) => {
    setSelectedMode(mode);
    const group = presets.find((p) => p.mode === mode);
    if (group && group.scenarios.length > 0) {
      setSelectedScenario(group.scenarios[0]);
    }
  };

  const stopRecording = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop error
    }
    if (recordStartRef.current) {
      const elapsedSec = (Date.now() - recordStartRef.current) / 1000;
      recordedDurationRef.current =
        (recordedDurationRef.current ?? 0) + Math.max(0.5, elapsedSec);
      recordStartRef.current = null;
    }
    setIsRecording(false);
    setInterimText("");
  }, []);

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setError("Voice input is not supported in this browser. Try Chrome/Edge or type below.");
      return;
    }

    stopSpeaking();
    setError("");

    try {
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      const rec = new Ctor();
      rec.lang = "en-IN";
      // Android Chrome duplicates transcripts under continuous=true; single-shot + full-array rebuild avoids repeats
      rec.continuous = !isMobile;
      rec.interimResults = true;

      baseDraftRef.current = draft.trim();

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let finalAll = "";
        let interimAll = "";
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = (res[0]?.transcript ?? "").trim();
          if (!text) continue;
          if (res.isFinal) {
            finalAll += (finalAll ? " " : "") + text;
          } else {
            interimAll += (interimAll ? " " : "") + text;
          }
        }
        const merged = [baseDraftRef.current, finalAll].filter(Boolean).join(" ");
        setDraft(merged);
        setInterimText(interimAll);
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setError("Microphone access was blocked. Allow microphone permission or type your response.");
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setError(`Voice capture error (${event.error}). You can continue by typing.`);
        }
        setIsRecording(false);
        setInterimText("");
      };

      rec.onend = () => {
        if (recordStartRef.current) {
          const elapsedSec = (Date.now() - recordStartRef.current) / 1000;
          recordedDurationRef.current =
            (recordedDurationRef.current ?? 0) + Math.max(0.5, elapsedSec);
          recordStartRef.current = null;
        }
        setIsRecording(false);
        setInterimText("");
      };

      recognitionRef.current = rec;
      recordStartRef.current = Date.now();
      setIsRecording(true);
      rec.start();
    } catch {
      setIsRecording(false);
      setError("Could not start microphone. Please check browser mic permissions.");
    }
  };

  async function handleStartSession() {
    const scenarioToUse = (customScenario.trim() || selectedScenario).trim();
    if (scenarioToUse.length < 3) {
      setError("Please select or enter a practice scenario.");
      return;
    }

    setBusyKey("start");
    setError("");
    stopSpeaking();

    try {
      const res = await api("/communication/sessions", {
        method: "POST",
        body: JSON.stringify({
          mode: selectedMode,
          scenario: scenarioToUse,
          difficulty,
          language_hint: languageHint,
        }),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, `Failed to start session (${res.status})`));
      }
      const data = await res.json();
      setActiveSession(data.session);
      setActiveLangHint(normalizeLangHint(data.session?.language_hint ?? languageHint));
      setMessages(data.messages ?? []);
      setScorecard(null);
      setShowTranscript(false);
      setShowHintCard(false);
      setDraft("");
      recordedDurationRef.current = null;

      if (autoSpeak && ttsSupported && data.messages?.[0]?.content) {
        speakText(data.messages[0].content, data.messages[0].id);
      }

      loadLobbyData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start practice session.");
    } finally {
      setBusyKey("");
    }
  }

  async function handleOpenSession(sessionId: string) {
    setBusyKey(`open-${sessionId}`);
    setError("");
    stopSpeaking();
    try {
      const res = await api(`/communication/sessions/${sessionId}`);
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, `Failed to open session (${res.status})`));
      }
      const data = await res.json();
      setActiveSession(data.session);
      setActiveLangHint(normalizeLangHint(data.session?.language_hint));
      setMessages(data.messages ?? []);
      setScorecard(data.session?.feedback_json ?? null);
      setShowTranscript(false);
      setShowHintCard(false);
      setDraft("");
      recordedDurationRef.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load session.");
    } finally {
      setBusyKey("");
    }
  }

  async function handleDeleteSession(sessionId: string) {
    setBusyKey(`del-${sessionId}`);
    setError("");
    try {
      const res = await api(`/communication/sessions/${sessionId}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, "Failed to delete session."));
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSession?.id === sessionId) {
        setActiveSession(null);
        setMessages([]);
        setScorecard(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete session.");
    } finally {
      setBusyKey("");
    }
  }

  async function handleSendTurn() {
    if (!activeSession) return;
    if (isRecording) {
      stopRecording();
    }

    const combined = [draft.trim(), interimText.trim()].filter(Boolean).join(" ").trim();
    if (combined.length < 2) {
      setError("Speak or type at least a short sentence first.");
      return;
    }

    const durationSec = recordedDurationRef.current;
    setBusyKey("turn");
    setError("");
    stopSpeaking();

    try {
      const res = await api(`/communication/sessions/${activeSession.id}/turn`, {
        method: "POST",
        body: JSON.stringify({
          content: combined,
          duration_sec: durationSec,
          language_hint: activeLangHint,
        }),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, `Coach reply failed (${res.status})`));
      }
      const data = await res.json();
      const nextMsgs: CommMessage[] = [];
      if (data.user_message) nextMsgs.push(data.user_message);
      if (data.assistant_message) nextMsgs.push(data.assistant_message);

      setMessages((prev) => [...prev, ...nextMsgs]);
      setDraft("");
      setInterimText("");
      recordedDurationRef.current = null;

      if (autoSpeak && ttsSupported && data.assistant_message?.content) {
        speakText(data.assistant_message.content, data.assistant_message.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send response.");
    } finally {
      setBusyKey("");
    }
  }

  async function handleFinishSession() {
    if (!activeSession) return;
    if (isRecording) stopRecording();
    stopSpeaking();

    setBusyKey("finish");
    setError("");
    try {
      const res = await api(`/communication/sessions/${activeSession.id}/finish`, {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, `Could not score session (${res.status})`));
      }
      const data = await res.json();
      setActiveSession(data.session);
      setScorecard(data.scorecard);
      setShowTranscript(false);
      loadLobbyData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate scorecard.");
    } finally {
      setBusyKey("");
    }
  }

  const userTurnCount = useMemo(
    () => messages.filter((m) => m.role === "user").length,
    [messages]
  );

  // --- ACTIVE SESSION OR SCORECARD VIEW ---
  if (activeSession) {
    const modeInfo = MODE_META[activeSession.mode] ?? MODE_META.conversation;
    const hintGuide = STRUCTURE_HINTS[activeSession.mode] ?? STRUCTURE_HINTS.conversation;
    const isCompleted = activeSession.status === "completed" && Boolean(scorecard);
    const readyToScore = userTurnCount >= 3;

    return (
      <div className="space-y-5">
        {/* Session Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-100 bg-white p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => {
                if (isRecording) stopRecording();
                stopSpeaking();
                setActiveSession(null);
                setMessages([]);
                setScorecard(null);
              }}
              className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50/70 text-[#5b21b6] transition hover:bg-purple-100"
              aria-label="Back to Communication Hub"
            >
              <ArrowLeft className="h-4 w-4"/>
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#5b21b6]">
                  {modeInfo.label}
                </span>
                <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium capitalize text-zinc-600">
                  {activeSession.difficulty}
                </span>
                {!isCompleted && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      readyToScore
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-purple-50 text-purple-700"
                    }`}
                  >
                    Turn {userTurnCount} &middot;{" "}
                    {readyToScore ? "Ready to score" : "Aim for 3+ turns"}
                  </span>
                )}
              </div>
              <h1 className="mt-1 text-base font-bold text-[#140d29] sm:text-lg">
                {activeSession.scenario}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isCompleted && (
              <div
                className="flex items-center rounded-xl border border-purple-200 bg-purple-50/60 p-0.5 text-[11px] font-semibold"
                title="Switch coaching hint language for your next turn"
              >
                {LANG_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setActiveLangHint(opt.code)}
                    className={`rounded-lg px-2 py-1 transition ${
                      activeLangHint === opt.code
                        ? "bg-[#5b21b6] text-white"
                        : "text-purple-900 hover:bg-white/80"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {ttsSupported && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) stopSpeaking();
                    setAutoSpeak((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    autoSpeak
                      ? "border-purple-200 bg-purple-50 text-[#5b21b6]"
                      : "border-zinc-200 bg-white text-zinc-600"
                  }`}
                >
                  {autoSpeak ? <Volume2 className="h-3.5 w-3.5"/> : <VolumeX className="h-3.5 w-3.5"/>}
                  Voice {autoSpeak ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  onClick={() => setSpeechRate((r) => (r === 1.0 ? 0.85 : 1.0))}
                  className="rounded-xl border border-purple-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5b21b6] hover:bg-purple-50"
                  title="Toggle coach speaking speed"
                >
                  {speechRate === 1.0 ? "1.0x" : "0.85x"}
                </button>
              </>
            )}

            {!isCompleted && (
              <button
                type="button"
                onClick={handleFinishSession}
                disabled={busyKey === "finish" || busyKey === "turn" || userTurnCount === 0}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-2xs transition disabled:opacity-50 ${
                  readyToScore
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-[#5b21b6] hover:bg-[#4c1d95]"
                }`}
              >
                {busyKey === "finish" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin"/>
                ) : (
                  <Award className="h-3.5 w-3.5"/>
                )}
                {busyKey === "finish" ? "Scoring..." : "Finish & Score"}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        {/* SCORECARD VIEW */}
        {isCompleted && scorecard && (
          <div className="space-y-5">
            <div className="rounded-3xl border border-purple-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-50 pb-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-[#5b21b6]">
                    <Award className="h-3.5 w-3.5"/> Session Scorecard
                  </span>
                  <h2 className="mt-2 text-xl font-bold text-[#140d29]">
                    Communication Report
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-zinc-600">{scorecard.summary}</p>
                </div>

                <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#5b21b6] to-[#7c3aed] text-white shadow-md">
                  <span className="text-3xl font-extrabold leading-none">
                    {scorecard.overall_score}
                  </span>
                  <span className="mt-1 text-[11px] font-medium text-purple-100">out of 100</span>
                </div>
              </div>

              {/* 4 Dimension Scores */}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    { key: "grammar", label: "Grammar" },
                    { key: "fluency", label: "Fluency" },
                    { key: "vocabulary", label: "Vocabulary" },
                    { key: "structure", label: "Structure" },
                  ] as const
                ).map((dim) => {
                  const val = scorecard.scores[dim.key] ?? 0;
                  return (
                    <div
                      key={dim.key}
                      className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-purple-900">{dim.label}</span>
                        <span className="text-sm font-bold text-[#5b21b6]">{val}/10</span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-purple-100">
                        <div
                          className="h-full rounded-full bg-[#5b21b6]"
                          style={{ width: `${Math.min(100, val * 10)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Objective Speech Stats */}
              {scorecard.stats && (
                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-lg bg-zinc-100 px-3 py-1 font-semibold text-zinc-700">
                    Turns: {scorecard.stats.turns}
                  </span>
                  <span className="rounded-lg bg-zinc-100 px-3 py-1 font-semibold text-zinc-700">
                    Words Spoken/Typed: {scorecard.stats.total_words}
                  </span>
                  {scorecard.stats.avg_wpm && (
                    <span className="rounded-lg bg-purple-50 px-3 py-1 font-semibold text-[#5b21b6]">
                      Avg Pace: {scorecard.stats.avg_wpm} WPM
                    </span>
                  )}
                  <span className="rounded-lg bg-amber-50 px-3 py-1 font-semibold text-amber-800">
                    Verbal Crutches: {scorecard.stats.total_fillers}
                  </span>
                </div>
              )}

              {/* Strengths & Improvements */}
              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                    Strengths
                  </h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-zinc-700">
                    {(scorecard.strengths ?? []).map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-100 bg-amber-50/40 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-amber-800">
                    Focus Areas
                  </h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-zinc-700">
                    {(scorecard.improvements ?? []).map((imp, idx) => (
                      <li key={idx}>{imp}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Top Rewrites with Listen & Repeat Shadowing */}
              {scorecard.top_rewrites && scorecard.top_rewrites.length > 0 && (
                <div className="mt-5 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#5b21b6]">
                    Top Phrasing Upgrades (Listen &amp; Repeat)
                  </h3>
                  {scorecard.top_rewrites.map((rw, idx) => {
                    const rwId = `rewrite-${idx}`;
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl border border-purple-100 bg-purple-50/30 p-3.5 text-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs text-zinc-500">
                              <span className="font-semibold text-zinc-700">You said:</span> {rw.said}
                            </p>
                            <p className="font-semibold text-[#3b0764]">
                              <span className="text-[#5b21b6]">Better:</span> {rw.better}
                            </p>
                            {rw.why && <p className="text-xs text-zinc-600">{rw.why}</p>}
                          </div>
                          {ttsSupported && (
                            <button
                              type="button"
                              onClick={() =>
                                speakingMsgId === rwId
                                  ? stopSpeaking()
                                  : speakText(rw.better, rwId)
                              }
                              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-purple-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5b21b6] hover:bg-purple-50"
                            >
                              {speakingMsgId === rwId ? (
                                <>
                                  <Square className="h-3 w-3"/> Stop
                                </>
                              ) : (
                                <>
                                  <Play className="h-3 w-3"/> Repeat
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Next Drill */}
              {scorecard.next_drill && (
                <div className="mt-5 rounded-2xl border border-purple-200 bg-purple-50/70 p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#5b21b6]">
                    Recommended Next 5-Minute Drill
                  </p>
                  <p className="mt-1 text-sm font-medium text-[#3b0764]">{scorecard.next_drill}</p>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSession(null);
                    setMessages([]);
                    setScorecard(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#5b21b6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4c1d95]"
                >
                  <Plus className="h-4 w-4"/>
                  Start New Practice
                </button>
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="rounded-xl border border-purple-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#5b21b6] hover:bg-purple-50"
                >
                  {showTranscript ? "Hide Transcript" : "Review Transcript"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CONVERSATION TRANSCRIPT & COMPOSER */}
        {(!isCompleted || showTranscript) && (
          <div className="rounded-3xl border border-purple-100 bg-white p-4 shadow-sm sm:p-5">
            <div className="max-h-[480px] space-y-4 overflow-y-auto pr-1">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const fb = msg.correction_json;
                const betterId = `${msg.id}-better`;
                const fillerWordsLabel =
                  fb?.fillers_found && fb.fillers_found.length > 0
                    ? fb.fillers_found.map((f) => f.word).join(", ")
                    : "";

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] ${
                        isUser
                          ? "bg-[#5b21b6] text-white"
                          : "border border-purple-100 bg-purple-50/40 text-zinc-800"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.content}</p>

                      {!isUser && ttsSupported && (
                        <div className="mt-2 flex items-center justify-between gap-3 border-t border-purple-100/80 pt-2 text-[11px] text-zinc-500">
                          <span>{msg.model && msg.model !== "opener" ? `via ${msg.model}` : "Coach"}</span>
                          <button
                            type="button"
                            onClick={() =>
                              speakingMsgId === msg.id
                                ? stopSpeaking()
                                : speakText(msg.content, msg.id)
                            }
                            className="inline-flex items-center gap-1 font-semibold text-[#5b21b6] hover:underline"
                          >
                            {speakingMsgId === msg.id ? (
                              <>
                                <Square className="h-3 w-3"/> Stop
                              </>
                            ) : (
                              <>
                                <Play className="h-3 w-3"/> Listen
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inline Coaching Card under each Student Turn */}
                    {isUser && (
                      <div className="mt-2 w-full max-w-[90%] rounded-2xl border border-purple-100 bg-purple-50/50 p-3 text-xs sm:max-w-[80%]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-zinc-600 ring-1 ring-purple-100">
                            {msg.word_count ?? 0} words
                          </span>
                          {msg.wpm && (
                            <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#5b21b6] ring-1 ring-purple-100">
                              {msg.wpm} WPM
                            </span>
                          )}
                          <span
                            title="Tracks verbal crutches like um, uh, basically, actually, you know, kind of, sort of, literally, I mean"
                            className={`rounded-full px-2.5 py-0.5 font-semibold ${
                              (msg.filler_count ?? 0) > 0
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {(msg.filler_count ?? 0) > 0
                              ? `${msg.filler_count} crutch${msg.filler_count === 1 ? "" : "es"}${
                                  fillerWordsLabel ? ` (${fillerWordsLabel})` : ""
                                }`
                              : "0 verbal crutches"}
                          </span>
                          {fb?.is_clean && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3"/> Natural phrasing
                            </span>
                          )}
                        </div>

                        {fb?.better_version && !fb.is_clean && (
                          <div className="mt-2 flex items-start justify-between gap-2 rounded-xl bg-white/80 p-2.5">
                            <p className="text-zinc-800">
                              <span className="font-bold text-[#5b21b6]">Better phrasing: </span>
                              {fb.better_version}
                            </p>
                            {ttsSupported && (
                              <button
                                type="button"
                                onClick={() =>
                                  speakingMsgId === betterId
                                    ? stopSpeaking()
                                    : speakText(fb.better_version ?? "", betterId)
                                }
                                title="Listen and repeat aloud to build speaking fluency"
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-1 text-[11px] font-semibold text-[#5b21b6] hover:bg-purple-100"
                              >
                                {speakingMsgId === betterId ? (
                                  <>
                                    <Square className="h-3 w-3"/> Stop
                                  </>
                                ) : (
                                  <>
                                    <Play className="h-3 w-3"/> Shadow
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        )}
                        {fb?.key_fix && (
                          <p className="mt-1.5 text-zinc-600">
                            <span className="font-semibold text-zinc-800">Tip: </span>
                            {fb.key_fix}
                          </p>
                        )}
                        {fb?.vocab_upgrade && (
                          <p className="mt-1 text-purple-900">
                            <span className="font-semibold">Vocab upgrade: </span>
                            {fb.vocab_upgrade}
                          </p>
                        )}
                        {fb?.helper_hint && (
                          <p className="mt-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 text-purple-950">
                            <span className="font-semibold text-[#5b21b6]">Helper note: </span>
                            {fb.helper_hint}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {busyKey === "turn" && (
                <div className="flex items-center gap-2 text-xs font-medium text-[#5b21b6]">
                  <Loader2 className="h-4 w-4 animate-spin"/>
                  Coach is analyzing your phrasing and replying...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* COMPOSER + STRUCTURE HINT HELPER */}
            {!isCompleted && (
              <div className="mt-4 border-t border-purple-100 pt-3">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHintCard((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50/70 px-2.5 py-1 text-[11px] font-semibold text-[#5b21b6] transition hover:bg-purple-100"
                  >
                    <Lightbulb className="h-3.5 w-3.5"/>
                    {showHintCard ? "Hide Structure Hint" : "Stuck? Show Structure Hint"}
                  </button>

                  {readyToScore && (
                    <span className="text-[11px] font-medium text-emerald-700">
                      Great momentum &mdash; click Finish &amp; Score whenever you are ready for your report.
                    </span>
                  )}
                </div>

                {showHintCard && (
                  <div className="mb-3 rounded-2xl border border-purple-200 bg-purple-50/60 p-3 text-xs text-purple-950">
                    <p className="font-bold text-[#5b21b6]">{hintGuide.title}</p>
                    <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-zinc-700">
                      {hintGuide.steps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {isRecording && (
                  <div className="mb-2.5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
                      Listening... speak clearly, then tap Stop or Send.
                    </span>
                    {interimText && (
                      <span className="max-w-[55%] truncate italic font-normal text-red-600">
                        {interimText}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (busyKey !== "turn") handleSendTurn();
                      }
                    }}
                    rows={2}
                    placeholder={
                      speechSupported
                        ? "Tap Speak to talk, or type your response here... (Enter to send)"
                        : "Type your response here... (Enter to send)"
                    }
                    className="w-full resize-none rounded-2xl border border-purple-200 bg-purple-50/20 px-4 py-3 text-sm text-zinc-800 outline-none focus:border-[#5b21b6] focus:bg-white"
                  />

                  <div className="flex shrink-0 items-center gap-2">
                    {speechSupported && (
                      <button
                        type="button"
                        onClick={toggleRecording}
                        disabled={busyKey === "turn"}
                        className={`inline-flex h-11 items-center gap-1.5 rounded-2xl px-4 text-xs font-semibold transition ${
                          isRecording
                            ? "bg-red-600 text-white hover:bg-red-700"
                            : "border border-purple-200 bg-purple-50 text-[#5b21b6] hover:bg-purple-100"
                        }`}
                      >
                        {isRecording ? <MicOff className="h-4 w-4"/> : <Mic className="h-4 w-4"/>}
                        {isRecording ? "Stop" : "Speak"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleSendTurn}
                      disabled={busyKey === "turn" || (!draft.trim() && !interimText.trim())}
                      className="inline-flex h-11 items-center gap-1.5 rounded-2xl bg-[#5b21b6] px-5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#4c1d95] disabled:opacity-50"
                    >
                      <Send className="h-4 w-4"/>
                      Send
                    </button>
                  </div>
                </div>

                {!speechSupported && (
                  <p className="mt-2 text-[11px] text-zinc-500">
                    Tip: Open SkillBuild in Chrome or Edge to enable live microphone speaking practice.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // --- LOBBY & SETUP VIEW ---
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#5b21b6] sm:text-3xl">
            Communication Skills
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Practice spoken English, group discussions, viva pitches, and natural phrasing with instant coaching.
          </p>
        </div>

        <button
          type="button"
          onClick={loadLobbyData}
          disabled={loadingInit}
          className="inline-flex items-center gap-2 rounded-xl border border-purple-200 bg-white px-4 py-2 text-xs font-semibold text-[#5b21b6] shadow-2xs transition hover:bg-purple-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingInit ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Personal Progress Strip (zero extra API calls) */}
      {lobbyStats.total > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-purple-100 bg-white px-4 py-3 shadow-2xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-700">
              Total Sessions
            </p>
            <p className="mt-1 text-2xl font-bold text-[#3b0764]">{lobbyStats.total}</p>
          </div>
          <div className="rounded-2xl border border-purple-100 bg-white px-4 py-3 shadow-2xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-700">
              Scored Reports
            </p>
            <p className="mt-1 text-2xl font-bold text-[#3b0764]">{lobbyStats.completed}</p>
          </div>
          <div className="rounded-2xl border border-purple-100 bg-white px-4 py-3 shadow-2xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-700">
              Average Score
            </p>
            <p className="mt-1 text-2xl font-bold text-[#5b21b6]">
              {lobbyStats.avgScore !== null ? `${lobbyStats.avgScore}/100` : "\u2014"}
            </p>
          </div>
          <div className="rounded-2xl border border-purple-100 bg-white px-4 py-3 shadow-2xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-700">
              Best Score
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              {lobbyStats.bestScore !== null ? `${lobbyStats.bestScore}/100` : "\u2014"}
            </p>
          </div>
        </div>
      )}

      {/* 4 Mode Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {presets.map((p) => {
          const isSelected = selectedMode === p.mode;
          return (
            <button
              key={p.mode}
              type="button"
              onClick={() => handleModeChange(p.mode)}
              className={`rounded-2xl border p-4 text-left transition ${
                isSelected
                  ? "border-[#5b21b6] bg-purple-50/80 shadow-sm ring-1 ring-[#5b21b6]/30"
                  : "border-purple-100 bg-white hover:border-purple-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    isSelected ? "bg-[#5b21b6] text-white" : "bg-purple-100 text-[#5b21b6]"
                  }`}
                >
                  <ModeIcon mode={p.mode} className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-purple-100/80 px-2.5 py-0.5 text-[10px] font-semibold text-[#5b21b6]">
                  {MODE_META[p.mode]?.badge ?? "Practice"}
                </span>
              </div>
              <h2 className="mt-3 text-sm font-bold text-[#140d29]">{p.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">{p.subtitle}</p>
            </button>
          );
        })}
      </div>

      {/* Main Grid: Session Launcher + Recent History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Session Setup Card */}
        <section className="rounded-3xl border border-purple-100 bg-white p-5 shadow-2xs lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-purple-50 pb-3">
            <Sparkles className="h-5 w-5 text-[#5b21b6]"/>
            <h2 className="text-base font-bold text-[#5b21b6]">
              Configure Your Practice Session
            </h2>
          </div>

          <div className="mt-4 space-y-4">
            {/* Preset Scenarios */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                Choose a Scenario
              </label>
              <div className="mt-2 grid grid-cols-1 gap-2">
                {(activePreset?.scenarios ?? []).map((sc) => {
                  const active = !customScenario.trim() && selectedScenario === sc;
                  return (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => {
                        setSelectedScenario(sc);
                        setCustomScenario("");
                      }}
                      className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                        active
                          ? "border-[#5b21b6] bg-purple-50 text-[#3b0764]"
                          : "border-purple-100 bg-white text-zinc-700 hover:bg-purple-50/40"
                      }`}
                    >
                      {sc}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Scenario */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                Or Enter Your Own Topic (optional)
              </label>
              <input
                type="text"
                value={customScenario}
                onChange={(e) => setCustomScenario(e.target.value)}
                maxLength={160}
                placeholder="e.g., Explaining my YOLO Border Surveillance project in an interview"
                className="mt-1.5 w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-zinc-800 outline-none focus:border-[#5b21b6]"
              />
            </div>

            {/* Difficulty & Helper Language */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                  Difficulty
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-purple-50/80 p-1">
                  {(["beginner", "intermediate", "advanced"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
                        difficulty === d
                          ? "bg-[#5b21b6] text-white shadow-2xs"
                          : "text-purple-900 hover:bg-white/70"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                  Coaching Hints Language
                </label>
                <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-xl bg-purple-50/80 p-1">
                  {LANG_OPTIONS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setLanguageHint(l.code)}
                      className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                        languageHint === l.code
                          ? "bg-[#5b21b6] text-white shadow-2xs"
                          : "text-purple-900 hover:bg-white/70"
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartSession}
              disabled={busyKey === "start"}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5b21b6] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#4c1d95] disabled:opacity-60"
            >
              {busyKey === "start" ? (
                <Loader2 className="h-4 w-4 animate-spin"/>
              ) : (
                <Mic className="h-4 w-4"/>
              )}
              {busyKey === "start" ? "Starting Session..." : "Start Speaking Practice"}
            </button>
          </div>
        </section>

        {/* Recent Practice Sessions */}
        <section className="rounded-3xl border border-purple-100 bg-white p-5 shadow-2xs lg:col-span-5">
          <div className="flex items-center justify-between border-b border-purple-50 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#5b21b6]"/>
              <h2 className="text-base font-bold text-[#5b21b6]">Recent Sessions</h2>
            </div>
            <span className="text-xs font-medium text-zinc-500">{sessions.length} saved</span>
          </div>

          <div className="mt-4 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
            {loadingInit ? (
              <p className="py-8 text-center text-xs text-zinc-500">Loading your history...</p>
            ) : sessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-purple-200 bg-purple-50/40 p-6 text-center text-xs text-zinc-500">
                No practice sessions yet. Pick a mode on the left and start your first conversation!
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-purple-100 bg-purple-50/25 p-3.5 transition hover:border-purple-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenSession(s.id)}
                      disabled={busyKey === `open-${s.id}`}
                      className="flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-[#5b21b6]">
                          {MODE_META[s.mode]?.label ?? s.mode}
                        </span>
                        {s.status === "completed" && typeof s.overall_score === "number" ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Score: {s.overall_score}/100
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            In Progress
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-[#140d29]">
                        {s.scenario}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        {formatDate(s.created_at)} &middot; <span className="capitalize">{s.difficulty}</span>
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteSession(s.id)}
                      disabled={busyKey === `del-${s.id}`}
                      aria-label="Delete session"
                      className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5"/>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
