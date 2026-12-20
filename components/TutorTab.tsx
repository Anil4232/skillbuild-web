"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Citation = {
  filename: string;
  unit_label?: string;
  file_type?: string;
  page_number: number;
  similarity?: number;
};

type TutorMsg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: string;
  provider?: string | null;
  model?: string | null;
  cached?: boolean;
  citations?: Citation[];
  created_at?: string;
};

type StudentFile = {
  id: string;
  filename: string;
  file_type?: string;
  page_count: number;
};

type TutorTabProps = {
  topicId: string;
  topicName: string;
};

const QUICK_PROMPTS = [
  "Explain this simply with an example",
  "Give a 5-mark R23 exam answer",
  "Explain this in simple Telugu + English",
  "Give me 1 practice problem with a hint",
];

function formatCitationChip(c: Citation): string {
  const ulabel = c.unit_label || "p.";
  if (ulabel.toLowerCase() === "image") {
    return `${c.filename}, Image`;
  }
  return `${c.filename}, ${ulabel} ${c.page_number}`;
}

function renderInline(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-purple-100">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={idx} className="italic text-purple-200">
          {tok.slice(1, -1)}
        </em>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-purple-950/70 px-1 py-0.5 font-mono text-[11px] text-purple-200"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{tok}</Fragment>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 text-xs leading-relaxed text-zinc-200">
      {segments.map((seg, sIdx) => {
        if (seg.startsWith("```") && seg.endsWith("```")) {
          const inner = seg.slice(3, -3).trim();
          const nlIdx = inner.indexOf("\n");
          const lang = nlIdx > -1 ? inner.slice(0, nlIdx).trim() : "";
          const code = nlIdx > -1 ? inner.slice(nlIdx + 1).trim() : inner;
          return (
            <div
              key={sIdx}
              className="rounded-lg border border-purple-500/25 bg-[#07040d] overflow-x-auto"
            >
              {lang && (
                <div className="border-b border-purple-500/20 px-2.5 py-1 text-[10px] font-mono uppercase text-purple-300">
                  {lang === "mermaid" ? "Diagram (Mermaid)" : lang}
                </div>
              )}
              <pre className="p-2.5 font-mono text-[11px] text-zinc-200 whitespace-pre">
                {code}
              </pre>
            </div>
          );
        }

        const lines = seg.split("\n");
        return (
          <div key={sIdx} className="space-y-1">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1" />;
              if (/^#{1,3}\s+/.test(trimmed)) {
                return (
                  <p key={lIdx} className="font-semibold text-purple-200 pt-1">
                    {renderInline(trimmed.replace(/^#{1,3}\s+/, ""))}
                  </p>
                );
              }
              if (/^[-*]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex gap-2 pl-1">
                    <span className="text-purple-400">•</span>
                    <span>{renderInline(trimmed.replace(/^[-*]\s+/, ""))}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

function sourceLabel(msg: TutorMsg): string | null {
  if (msg.role !== "assistant") return null;
  if (msg.cached || msg.provider === "semantic_cache") return "Instant Cache";
  if (msg.provider === "gemini_byok") return "Personal Gemini Key";
  if (msg.provider === "safety_local") return "Safety Guard";
  if (msg.model) return msg.model;
  return msg.provider ?? null;
}

export default function TutorTab({ topicId, topicName }: TutorTabProps) {
  const [messages, setMessages] = useState<TutorMsg[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<"beginner" | "exam">("beginner");
  const [justExplain, setJustExplain] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // Private Multi-Format RAG File state
  const [files, setFiles] = useState<StudentFile[]>([]);
  const [useMyFiles, setUseMyFiles] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState<string>("all");

  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    async function loadData() {
      setLoadingHistory(true);
      setError("");
      try {
        const [histRes, docsRes] = await Promise.all([
          api(`/tutor/history/${topicId}`),
          api("/documents"),
        ]);
        if (!active) return;

        if (histRes.ok) {
          const data = await histRes.json();
          setMessages(data.messages ?? []);
        } else {
          setError(`Could not load chat history (${histRes.status})`);
        }

        if (docsRes.ok) {
          const dJson = await docsRes.json();
          setFiles(dJson.documents ?? []);
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Failed to load tutor");
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    loadData();
    return () => {
      active = false;
    };
  }, [topicId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function sendMessage(overrideText?: string) {
    const q = (overrideText ?? question).trim();
    if (!q || sending) return;

    setError("");
    setSending(true);
    setQuestion("");

    const tempUserId = `temp-user-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempUserId, role: "user", content: q, mode },
    ]);

    const ragActive = useMyFiles && files.length > 0;

    try {
      const res = await api("/tutor/messages", {
        method: "POST",
        body: JSON.stringify({
          topic_id: topicId,
          question: q,
          mode,
          just_explain: mode === "beginner" ? justExplain : false,
          use_my_pdfs: ragActive,
          document_ids:
            ragActive && selectedFileId !== "all" ? [selectedFileId] : null,
        }),
      });

      if (!res.ok) {
        let detail = `Error ${res.status}`;
        try {
          const body = await res.json();
          if (body?.detail) detail = String(body.detail);
        } catch {
          detail = await res.text();
        }
        setError(detail);
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
        setQuestion(q);
        return;
      }

      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: data.message_id || `assistant-${Date.now()}`,
          role: "assistant",
          content: data.answer,
          mode,
          provider: data.provider,
          model: data.model,
          cached: Boolean(data.cached),
          citations: Array.isArray(data.citations) ? data.citations : [],
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to reach AI Tutor");
      setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
      setQuestion(q);
    } finally {
      setSending(false);
    }
  }

  async function submitReport(messageId: string) {
    const reason = reportReason.trim();
    if (!reason) return;
    try {
      const res = await api("/tutor/report", {
        method: "POST",
        body: JSON.stringify({ message_id: messageId, reason }),
      });
      if (res.ok) {
        setReportedIds((prev) => ({ ...prev, [messageId]: true }));
        setReportingId(null);
        setReportReason("");
      }
    } catch {
      // Ignore transient report error
    }
  }

  return (
    <div className="flex flex-col space-y-3">
      {/* Mode & Private Multi-Format File RAG Controls */}
      <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setMode("beginner")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                mode === "beginner"
                  ? "bg-purple-600 text-white"
                  : "border border-purple-500/25 text-zinc-300 hover:bg-purple-500/10"
              }`}
            >
              Beginner (Hint-First)
            </button>
            <button
              type="button"
              onClick={() => setMode("exam")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                mode === "exam"
                  ? "bg-purple-600 text-white"
                  : "border border-purple-500/25 text-zinc-300 hover:bg-purple-500/10"
              }`}
            >
              Exam Answer (R23)
            </button>
          </div>

          {mode === "beginner" && (
            <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={justExplain}
                onChange={(e) => setJustExplain(e.target.checked)}
                className="accent-purple-500"
              />
              Just explain directly
            </label>
          )}
        </div>

        {/* Private Files RAG Row */}
        <div className="pt-2 border-t border-purple-500/15 flex flex-wrap items-center justify-between gap-2">
          {files.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-purple-200 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={useMyFiles}
                  onChange={(e) => setUseMyFiles(e.target.checked)}
                  className="accent-purple-500"
                />
                Use My Files
              </label>

              {useMyFiles && (
                <select
                  value={selectedFileId}
                  onChange={(e) => setSelectedFileId(e.target.value)}
                  className="max-w-[200px] rounded-md border border-purple-500/30 bg-[#090611] px-2 py-0.5 text-[11px] text-zinc-200"
                >
                  <option value="all">All Files ({files.length})</option>
                  {files.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.filename}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <span className="text-[11px] text-zinc-400">
              No private files uploaded yet
            </span>
          )}

          <Link
            href="/files"
            className="text-[11px] text-purple-300 hover:text-purple-200 underline"
          >
            {files.length > 0 ? "Manage Files" : "Upload File →"}
          </Link>
        </div>

        <p className="text-[11px] text-zinc-400">
          Topic-grounded tutor for <span className="text-purple-300">{topicName}</span>.
          Avoid sharing personal details (phone, roll no., email).
        </p>
      </div>

      {/* Chat Thread */}
      <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-3 min-h-[250px] max-h-[370px] overflow-y-auto space-y-3">
        {loadingHistory ? (
          <p className="text-xs text-zinc-400">Loading previous doubts...</p>
        ) : messages.length === 0 ? (
          <div className="space-y-3 py-2">
            <p className="text-xs text-zinc-400">
              Ask any doubt in English or Telugu. Try a quick starter:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => sendMessage(prompt)}
                  className="rounded-lg border border-purple-500/25 bg-[#120c22] px-2.5 py-1.5 text-[11px] text-purple-200 hover:border-purple-400/50 hover:bg-purple-950/40 text-left transition"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const badge = sourceLabel(msg);
            const canReport =
              !isUser &&
              Boolean(msg.id) &&
              !msg.id.startsWith("assistant-") &&
              msg.provider !== "safety_local";

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-3.5 py-2.5 ${
                    isUser
                      ? "bg-purple-600/90 text-white text-xs leading-relaxed"
                      : "border border-purple-500/25 bg-[#120c22] w-full"
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <FormattedMessage content={msg.content} />
                  )}

                  {!isUser && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-purple-500/15 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-medium text-emerald-300">
                        Cited from your files:
                      </span>
                      {msg.citations.map((c, idx) => (
                        <span
                          key={`${c.filename}-${c.page_number}-${idx}`}
                          className="rounded-md border border-emerald-500/35 bg-emerald-950/40 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200"
                        >
                          {formatCitationChip(c)}
                        </span>
                      ))}
                    </div>
                  )}

                  {!isUser && (
                    <div className="mt-2 pt-2 border-t border-purple-500/15 flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                      <span className="truncate">
                        {badge ? `via ${badge}` : "AI Tutor"}
                      </span>
                      {canReport && (
                        reportedIds[msg.id] ? (
                          <span className="text-emerald-400">Reported ✓</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setReportingId(reportingId === msg.id ? null : msg.id)
                            }
                            className="text-zinc-400 hover:text-amber-300 transition"
                          >
                            Report issue
                          </button>
                        )
                      )}
                    </div>
                  )}

                  {reportingId === msg.id && (
                    <div className="mt-2 flex gap-1.5">
                      <input
                        type="text"
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        placeholder="What was wrong or unclear?"
                        className="flex-1 rounded-md border border-purple-500/30 bg-[#090611] px-2 py-1 text-[11px] text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => submitReport(msg.id)}
                        className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        Send
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="rounded-xl border border-purple-500/20 bg-[#120c22] px-3.5 py-2.5 text-xs text-purple-300 animate-pulse">
            {useMyFiles && files.length > 0
              ? "Searching your uploaded files & preparing cited answer..."
              : "Thinking..."}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200 space-y-1">
          <p>{error}</p>
          {error.toLowerCase().includes("settings") && (
            <Link href="/settings" className="underline text-purple-300">
              Open Settings to add a personal Gemini key →
            </Link>
          )}
        </div>
      )}

      {/* Question Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          disabled={sending}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={
            useMyFiles && files.length > 0
              ? "Ask a question from your uploaded files..."
              : "Ask a doubt about this topic..."
          }
          className="flex-1 rounded-lg border border-purple-500/30 bg-[#090611] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !question.trim()}
          className="rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white transition"
        >
          Ask
        </button>
      </form>
    </div>
  );
}
