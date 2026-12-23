"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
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
  pending?: boolean;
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

interface CommunicationCoachProps {
  onSessionActiveChange?: (active: boolean) => void;
}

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
      "Click Shadow on the Better phrasing tip and repeat it aloud once.",
    ],
  },
};

const LANG_OPTIONS: { code: LangHint; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "en-te", label: "EN+TE" },
  { code: "te", label: "TE" },
  { code: "hi", label: "HI" },
];

const DIFFICULTIES: Difficulty[] = ["beginner", "intermediate", "advanced"];

function normalizeLangHint(val?: string | null): LangHint {
  if (val === "te" || val === "hi" || val === "en-te") return val;
  return "en";
}

function normalizeDifficulty(val?: string | null): Difficulty {
  if (val === "beginner" || val === "advanced") return val;
  return "intermediate";
}

function ModeIcon({ mode, className = "h-5 w-5" }: { mode: CommMode; className?: string }) {
  if (mode === "gd") return <Users className={className} />;
  if (mode === "viva") return <Mic className={className} />;
  if (mode === "polisher") return <Wand2 className={className} />;
  return <MessageSquare className={className} />;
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

export default function CommunicationCoach({ onSessionActiveChange }: CommunicationCoachProps) {
  const [presets, setPresets] = useState<PresetGroup[]>(FALLBACK_PRESETS);
  const [sessions, setSessions] = useState<CommSession[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  // Navigation: Lobby (setupMode=null, activeSession=null) -> Mode Setup (setupMode!=null) -> Active Chat (activeSession!=null)
  const [setupMode, setSetupMode] = useState<CommMode | null>(null);
  const [selectedScenario, setSelectedScenario] = useState("");
  const [customScenario, setCustomScenario] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("intermediate");
  const [languageHint, setLanguageHint] = useState<LangHint>("en");

  // Active session state
  const [activeSession, setActiveSession] = useState<CommSession | null>(null);
  const [activeDifficulty, setActiveDifficulty] = useState<Difficulty>("intermediate");
  const [activeLangHint, setActiveLangHint] = useState<LangHint>("en");
  const [bannerOpen, setBannerOpen] = useState(false);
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

  // Toggle AppShell full-bleed layout whenever inside a session
  useEffect(() => {
    onSessionActiveChange?.(Boolean(activeSession));
    return () => {
      onSessionActiveChange?.(false);
    };
  }, [activeSession, onSessionActiveChange]);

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

  const setupPreset = useMemo(
    () => (setupMode ? presets.find((p) => p.mode === setupMode) ?? presets[0] : null),
    [presets, setupMode]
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

  const openModeSetup = (mode: CommMode) => {
    setError("");
    setSetupMode(mode);
    const group = presets.find((p) => p.mode === mode);
    setSelectedScenario(group?.scenarios?.[0] ?? "");
    setCustomScenario("");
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
    if (!setupMode) return;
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
          mode: setupMode,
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
      setActiveDifficulty(normalizeDifficulty(data.session?.difficulty ?? difficulty));
      setActiveLangHint(normalizeLangHint(data.session?.language_hint ?? languageHint));
      setBannerOpen(false);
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
      setActiveDifficulty(normalizeDifficulty(data.session?.difficulty));
      setActiveLangHint(normalizeLangHint(data.session?.language_hint));
      setBannerOpen(false);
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
    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: CommMessage = {
      id: tempId,
      session_id: activeSession.id,
      role: "user",
      content: combined,
      word_count: combined.split(/\s+/).filter(Boolean).length,
      pending: true,
    };

    // Optimistic UI: show student message immediately and clear composer
    setMessages((prev) => [...prev, optimisticMsg]);
    setDraft("");
    setInterimText("");
    recordedDurationRef.current = null;
    setBannerOpen(false);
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
          difficulty: activeDifficulty,
        }),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, `Coach reply failed (${res.status})`));
      }
      const data = await res.json();

      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        const added: CommMessage[] = [];
        if (data.user_message) {
          added.push(data.user_message);
        } else {
          added.push({ ...optimisticMsg, pending: false, correction_json: data.feedback });
        }
        if (data.assistant_message) {
          added.push(data.assistant_message);
        }
        return [...withoutTemp, ...added];
      });

      if (autoSpeak && ttsSupported && data.assistant_message?.content) {
        speakText(data.assistant_message.content, data.assistant_message.id);
      }
    } catch (e) {
      // Restore draft if request failed so the student never loses what they said
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(combined);
      setError(e instanceof Error ? e.message : "Failed to send response.");
    } finally {
      setBusyKey("");
    }
  }

  async function handleFinishSession() {
    if (!activeSession) return;
    if (isRecording) stopRecording();
    stopSpeaking();
    setBannerOpen(false);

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

  const exitToLobby = () => {
    if (isRecording) stopRecording();
    stopSpeaking();
    setActiveSession(null);
    setSetupMode(null);
    setBannerOpen(false);
    setMessages([]);
    setScorecard(null);
    setError("");
  };

  const userTurnCount = useMemo(
    () => messages.filter((m) => m.role === "user" && !m.pending).length,
    [messages]
  );

  // =====================================================================
  // VIEW 1: FULL-SCREEN ACTIVE SESSION (ChatGPT / Gemini style)
  // =====================================================================
  if (activeSession) {
    const modeInfo = MODE_META[activeSession.mode] ?? MODE_META.conversation;
    const hintGuide = STRUCTURE_HINTS[activeSession.mode] ?? STRUCTURE_HINTS.conversation;
    const isCompleted = activeSession.status === "completed" && Boolean(scorecard);
    const readyToScore = userTurnCount >= 3;

    return (
      <div className="flex min-h-[calc(100dvh-60px)] w-full flex-1 flex-col bg-white/75">
        {/* SLIM TOP BANNER DIRECTLY BELOW MAIN HEADER */}
        <div className="sticky top-0 z-30 border-b border-purple-200/80 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={exitToLobby}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-[#5b21b6] transition hover:bg-purple-100"
                aria-label="Back to Communication Skills"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>

              {/* Clickable banner title + dropdown arrow */}
              <button
                type="button"
                onClick={() => setBannerOpen((v) => !v)}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1 text-left transition hover:bg-purple-50/80"
                aria-expanded={bannerOpen}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-[#5b21b6]">
                      {modeInfo.label}
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold capitalize text-zinc-500">
                      {activeDifficulty} &middot; {activeLangHint.toUpperCase()}
                    </span>
                  </div>
                  <p className="truncate text-xs font-bold text-[#140d29] sm:text-sm">
                    {activeSession.scenario}
                  </p>
                </div>

                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#5b21b6] transition-transform duration-200 ${
                    bannerOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>

            {!isCompleted && (
              <button
                type="button"
                onClick={handleFinishSession}
                disabled={busyKey === "finish" || busyKey === "turn" || userTurnCount === 0}
                className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition disabled:opacity-45 ${
                  readyToScore
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-[#5b21b6] hover:bg-[#4c1d95]"
                }`}
              >
                {busyKey === "finish" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Award className="h-3.5 w-3.5" />
                )}
                <span>{busyKey === "finish" ? "Scoring..." : "Finish"}</span>
              </button>
            )}
          </div>

          {/* EXPANDABLE DROPDOWN PANEL (Difficulty, Hints Language, Voice, Structure Hint) */}
          {bannerOpen && (
            <div className="border-t border-purple-100 bg-purple-50/70 px-3 py-3 sm:px-6">
              <div className="mx-auto max-w-4xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#3b0764]">{activeSession.scenario}</p>
                  {!isCompleted && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        readyToScore
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-white text-purple-700 ring-1 ring-purple-200"
                      }`}
                    >
                      Turn {userTurnCount} &middot;{" "}
                      {readyToScore ? "Ready to score" : "Aim for 3+ turns"}
                    </span>
                  )}
                </div>

                {!isCompleted && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-purple-900">
                        Difficulty Level
                      </p>
                      <div className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-white p-1 ring-1 ring-purple-200/80">
                        {DIFFICULTIES.map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setActiveDifficulty(d)}
                            className={`rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
                              activeDifficulty === d
                                ? "bg-[#5b21b6] text-white"
                                : "text-purple-900 hover:bg-purple-50"
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-purple-900">
                        Coaching Hints Language
                      </p>
                      <div className="mt-1 grid grid-cols-4 gap-1 rounded-xl bg-white p-1 ring-1 ring-purple-200/80">
                        {LANG_OPTIONS.map((opt) => (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => setActiveLangHint(opt.code)}
                            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                              activeLangHint === opt.code
                                ? "bg-[#5b21b6] text-white"
                                : "text-purple-900 hover:bg-purple-50"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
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
                            ? "border-[#5b21b6] bg-[#5b21b6] text-white"
                            : "border-purple-200 bg-white text-zinc-700"
                        }`}
                      >
                        {autoSpeak ? (
                          <Volume2 className="h-3.5 w-3.5" />
                        ) : (
                          <VolumeX className="h-3.5 w-3.5" />
                        )}
                        Auto-Speak {autoSpeak ? "On" : "Off"}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSpeechRate((r) => (r === 1.0 ? 0.85 : 1.0))}
                        className="rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#5b21b6] hover:bg-purple-50"
                      >
                        Speed: {speechRate === 1.0 ? "1.0x" : "0.85x"}
                      </button>
                    </>
                  )}

                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => setShowHintCard((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        showHintCard
                          ? "border-[#5b21b6] bg-purple-100 text-[#5b21b6]"
                          : "border-purple-200 bg-white text-[#5b21b6] hover:bg-purple-50"
                      }`}
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                      {showHintCard ? "Hide Structure Hint" : "Structure Hint"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ERROR BANNER */}
        {error && (
          <div className="mx-auto mt-3 w-full max-w-3xl px-3 sm:px-6">
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 sm:text-sm">
              {error}
            </div>
          </div>
        )}

        {/* SCORECARD VIEW */}
        {isCompleted && scorecard && (
          <div className="mx-auto w-full max-w-3xl px-3 py-5 sm:px-6">
            <div className="rounded-3xl border border-purple-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-50 pb-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-[#5b21b6]">
                    <Award className="h-3.5 w-3.5" /> Session Scorecard
                  </span>
                  <h2 className="mt-2 text-xl font-bold text-[#140d29]">
                    Communication Report
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-zinc-600">{scorecard.summary}</p>
                </div>

                <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#5b21b6] to-[#7c3aed] text-white shadow-md sm:h-24 sm:w-24">
                  <span className="text-2xl font-extrabold leading-none sm:text-3xl">
                    {scorecard.overall_score}
                  </span>
                  <span className="mt-1 text-[10px] font-medium text-purple-100 sm:text-[11px]">
                    out of 100
                  </span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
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
                      className="rounded-2xl border border-purple-100 bg-purple-50/40 p-3.5"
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

              {scorecard.stats && (
                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-lg bg-zinc-100 px-3 py-1 font-semibold text-zinc-700">
                    Turns: {scorecard.stats.turns}
                  </span>
                  <span className="rounded-lg bg-zinc-100 px-3 py-1 font-semibold text-zinc-700">
                    Words: {scorecard.stats.total_words}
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
                                  <Square className="h-3 w-3" /> Stop
                                </>
                              ) : (
                                <>
                                  <Play className="h-3 w-3" /> Repeat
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
                  onClick={exitToLobby}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#5b21b6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4c1d95]"
                >
                  <Plus className="h-4 w-4" />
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

        {/* FULL-WIDTH CONVERSATION STREAM (NO NESTED WINDOW) */}
        {(!isCompleted || showTranscript) && (
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-3 pb-36 pt-4 sm:px-6 lg:pb-8">
            {showHintCard && !isCompleted && (
              <div className="mb-4 rounded-2xl border border-purple-200 bg-purple-50/80 p-3.5 text-xs text-purple-950">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#5b21b6]">{hintGuide.title}</p>
                  <button
                    type="button"
                    onClick={() => setShowHintCard(false)}
                    className="text-[11px] font-semibold text-purple-700 hover:underline"
                  >
                    Hide
                  </button>
                </div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-zinc-700">
                  {hintGuide.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            )}

            <div className="flex-1 space-y-5">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const fb = msg.correction_json;
                const betterId = `${msg.id}-better`;
                const fillerWordsLabel =
                  fb?.fillers_found && fb.fillers_found.length > 0
                    ? fb.fillers_found.map((f) => f.word).join(", ")
                    : "";

                if (!isUser) {
                  return (
                    <div key={msg.id} className="space-y-2">
                      <div className="rounded-2xl border border-purple-100/90 bg-purple-50/45 px-4 py-3.5 text-[15px] leading-relaxed text-zinc-800">
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                        {ttsSupported && (
                          <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-purple-100/80 pt-2 text-[11px] text-zinc-500">
                            <span>
                              {msg.model && msg.model !== "opener" ? `Coach ? ${msg.model}` : "Coach"}
                            </span>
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
                                  <Square className="h-3 w-3" /> Stop
                                </>
                              ) : (
                                <>
                                  <Play className="h-3 w-3" /> Listen
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex flex-col items-end space-y-2">
                    <div
                      className={`max-w-[92%] rounded-2xl bg-[#5b21b6] px-4 py-3 text-[15px] leading-relaxed text-white sm:max-w-[82%] ${
                        msg.pending ? "opacity-80" : ""
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>

                    {!msg.pending && (
                      <div className="w-full rounded-2xl border border-purple-100 bg-purple-50/45 p-3 text-xs sm:max-w-[88%]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-zinc-600 ring-1 ring-purple-100">
                            {msg.word_count ?? 0} words
                          </span>
                          {msg.wpm && (
                            <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#5b21b6] ring-1 ring-purple-100">
                              {msg.wpm} WPM
                            </span>
                          )}
                          <span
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
                              <CheckCircle2 className="h-3 w-3" /> Natural phrasing
                            </span>
                          )}
                        </div>

                        {fb?.better_version && !fb.is_clean && (
                          <div className="mt-2 flex items-start justify-between gap-2 rounded-xl bg-white/90 p-2.5">
                            <p className="text-zinc-800">
                              <span className="font-bold text-[#5b21b6]">Better: </span>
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
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-1 text-[11px] font-semibold text-[#5b21b6] hover:bg-purple-100"
                              >
                                {speakingMsgId === betterId ? (
                                  <>
                                    <Square className="h-3 w-3" /> Stop
                                  </>
                                ) : (
                                  <>
                                    <Play className="h-3 w-3" /> Shadow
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
                          <p className="mt-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 text-purple-950">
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
                <div className="inline-flex items-center gap-2 rounded-2xl border border-purple-100 bg-purple-50/70 px-4 py-2.5 text-xs font-semibold text-[#5b21b6]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Coach is replying...
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          </div>
        )}

        {/* PINNED FULL-WIDTH BOTTOM COMPOSER (like ChatGPT / Gemini) */}
        {!isCompleted && (
          <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-purple-200/80 bg-white/95 px-3 py-2.5 backdrop-blur lg:sticky lg:z-20 lg:px-6 lg:py-3">
            <div className="mx-auto max-w-3xl">
              {isRecording && (
                <div className="mb-2 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
                    Listening...
                  </span>
                  {interimText && (
                    <span className="max-w-[65%] truncate italic font-normal text-red-600">
                      {interimText}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (busyKey !== "turn") handleSendTurn();
                    }
                  }}
                  rows={1}
                  placeholder={
                    speechSupported
                      ? "Tap mic to speak or type here..."
                      : "Type your response here..."
                  }
                  className="max-h-32 min-h-[44px] w-full resize-none rounded-2xl border border-purple-200 bg-purple-50/25 px-3.5 py-2.5 text-sm text-zinc-800 outline-none focus:border-[#5b21b6] focus:bg-white"
                />

                {speechSupported && (
                  <button
                    type="button"
                    onClick={toggleRecording}
                    disabled={busyKey === "turn"}
                    aria-label={isRecording ? "Stop recording" : "Start voice input"}
                    className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3.5 text-xs font-semibold transition ${
                      isRecording
                        ? "bg-red-600 text-white hover:bg-red-700"
                        : "border border-purple-200 bg-purple-50 text-[#5b21b6] hover:bg-purple-100"
                    }`}
                  >
                    {isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    <span className="hidden sm:inline">{isRecording ? "Stop" : "Speak"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSendTurn}
                  disabled={busyKey === "turn" || (!draft.trim() && !interimText.trim())}
                  aria-label="Send response"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#5b21b6] px-4 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#4c1d95] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =====================================================================
  // VIEW 2: MODE-SPECIFIC "CONFIGURE YOUR PRACTICE SESSION"
  // =====================================================================
  if (setupMode && setupPreset) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSetupMode(null);
              setError("");
            }}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-white text-[#5b21b6] shadow-2xs transition hover:bg-purple-50"
            aria-label="Back to Communication modes"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#5b21b6]">
              {MODE_META[setupMode]?.badge ?? "Practice"}
            </span>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-[#5b21b6] sm:text-2xl">
              {setupPreset.title}
            </h1>
            <p className="text-xs text-zinc-600 sm:text-sm">{setupPreset.subtitle}</p>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        <section className="rounded-3xl border border-purple-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-2 border-b border-purple-50 pb-3">
            <Sparkles className="h-5 w-5 text-[#5b21b6]" />
            <h2 className="text-base font-bold text-[#5b21b6]">
              Configure Your Practice Session
            </h2>
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                Choose a Scenario
              </label>
              <div className="mt-2 grid grid-cols-1 gap-2">
                {setupPreset.scenarios.map((sc) => {
                  const active = !customScenario.trim() && selectedScenario === sc;
                  return (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => {
                        setSelectedScenario(sc);
                        setCustomScenario("");
                      }}
                      className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition sm:text-sm ${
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                  Difficulty
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-purple-50/80 p-1">
                  {DIFFICULTIES.map((d) => (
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
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
              {busyKey === "start" ? "Starting Session..." : "Start Speaking Practice"}
            </button>
          </div>
        </section>
      </div>
    );
  }

  // =====================================================================
  // VIEW 3: CLEAN LOBBY (4 Mode Cards + Recent Sessions ? NO inline setup card)
  // =====================================================================
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#5b21b6] sm:text-3xl">
            Communication Skills
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Select a practice mode to configure and start a live voice or text session.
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

      {/* Personal Progress Strip */}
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

      {/* 4 Practice Mode Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {presets.map((p) => (
          <button
            key={p.mode}
            type="button"
            onClick={() => openModeSetup(p.mode)}
            className="group flex flex-col justify-between rounded-3xl border border-purple-100 bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-[#5b21b6] hover:shadow-md"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-purple-100 text-[#5b21b6] transition group-hover:bg-[#5b21b6] group-hover:text-white">
                  <ModeIcon mode={p.mode} className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-purple-50 px-3 py-1 text-[11px] font-semibold text-[#5b21b6]">
                  {MODE_META[p.mode]?.badge ?? "Practice"}
                </span>
              </div>
              <h2 className="mt-4 text-base font-bold text-[#140d29]">{p.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600">{p.subtitle}</p>
            </div>
            <p className="mt-4 text-xs font-semibold text-[#5b21b6] group-hover:underline">
              Configure &amp; Start &rarr;
            </p>
          </button>
        ))}
      </div>

      {/* Recent Practice Sessions */}
      <section className="rounded-3xl border border-purple-100 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between border-b border-purple-50 pb-3">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-[#5b21b6]" />
            <h2 className="text-base font-bold text-[#5b21b6]">Recent Sessions</h2>
          </div>
          <span className="text-xs font-medium text-zinc-500">{sessions.length} saved</span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {loadingInit ? (
            <p className="col-span-full py-6 text-center text-xs text-zinc-500">
              Loading your history...
            </p>
          ) : sessions.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-purple-200 bg-purple-50/40 p-6 text-center text-xs text-zinc-500">
              No practice sessions yet. Tap any mode above to start your first session!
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
                      {formatDate(s.created_at)} &middot;{" "}
                      <span className="capitalize">{s.difficulty}</span>
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteSession(s.id)}
                    disabled={busyKey === `del-${s.id}`}
                    aria-label="Delete session"
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
