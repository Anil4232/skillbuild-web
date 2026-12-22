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
  "Give a 5-mark exam answer",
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

function cleanLatexSegment(expr: string): string {
  return expr
    .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^}]*)\}/g, "$1")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^}]*)\}/g, "\u221a($1)")
    .replace(/\\times\b/g, "\u00d7")
    .replace(/\\cdot\b/g, "\u00b7")
    .replace(/\\le\b|\\leq\b/g, "\u2264")
    .replace(/\\ge\b|\\geq\b/g, "\u2265")
    .replace(/\\ne\b|\\neq\b/g, "\u2260")
    .replace(/\\approx\b/g, "\u2248")
    .replace(/\\pm\b/g, "\u00b1")
    .replace(/\\rightarrow\b|\\to\b/g, "\u2192")
    .replace(/\\infty\b/g, "\u221e")
    .replace(/\\sum\b/g, "\u2211")
    .replace(/\\alpha\b/g, "\u03b1")
    .replace(/\\beta\b/g, "\u03b2")
    .replace(/\\theta\b/g, "\u03b8")
    .replace(/\\lambda\b/g, "\u03bb")
    .replace(/\\mu\b/g, "\u03bc")
    .replace(/\\sigma\b/g, "\u03c3")
    .replace(/\\pi\b/g, "\u03c0")
    .replace(/\\(log|ln|sin|cos|tan|min|max|arg\s*max|arg\s*min)\b/g, "$1")
    .replace(/([_^])\{([^}]*)\}/g, "$1$2")
    .replace(/\\([a-zA-Z]+)/g, "$1")
    .trim();
}

function cleanInlineMath(text: string): string {
  return text
    .split(/(`[^`]+`)/g)
    .map((part) => {
      if (part.startsWith("`") && part.endsWith("`")) return part;
      return part
        .replace(/\$\$([^$\n]+?)\$\$/g, (_, expr: string) => cleanLatexSegment(expr))
        .replace(
          /\$(?!\s)([^$\n]+?)(?<!\s)\$/g,
          (full: string, expr: string) => {
            if (/^\d[\d,.]*$/.test(expr.trim())) return full;
            return cleanLatexSegment(expr);
          }
        );
    })
    .join("");
}

function renderInline(text: string) {
  const cleaned = cleanInlineMath(text);
  const tokens = cleaned.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-purple-950">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={idx} className="italic text-purple-800">
          {tok.slice(1, -1)}
        </em>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-purple-950/70 px-1 py-0.5 font-mono text-[11px] text-purple-800"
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
    <div className="space-y-2 text-xs leading-relaxed text-slate-800">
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
                <div className="border-b border-purple-100 px-2.5 py-1 text-[10px] font-mono uppercase text-purple-700">
                  {lang === "mermaid" ? "Diagram (Mermaid)" : lang}
                </div>
              )}
              <pre className="p-2.5 font-mono text-[11px] text-slate-800 whitespace-pre">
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
              if (/^[-*_]{3,}$/.test(trimmed)) {
                return <hr key={lIdx} className="my-2 border-purple-200/80" />;
              }
              if (/^#{1,3}\s+/.test(trimmed)) {
                return (
                  <p key={lIdx} className="font-semibold text-purple-800 pt-1">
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
      <div className="rounded-xl border border-purple-100 bg-purple-50/70 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setMode("beginner")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                mode === "beginner"
                  ? "bg-purple-600 text-white"
                  : "border border-purple-500/25 text-slate-700 hover:bg-purple-500/10"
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
                  : "border border-purple-500/25 text-slate-700 hover:bg-purple-500/10"
              }`}
            >
              Exam Answer
            </button>
          </div>

          {mode === "beginner" && (
            <label className="flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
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
        <div className="pt-2 border-t border-purple-100 flex flex-wrap items-center justify-between gap-2">
          {files.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-purple-800 cursor-pointer font-medium">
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
                  className="max-w-[200px] rounded-md border border-purple-200 bg-[#f6f3ff] px-2 py-0.5 text-[11px] text-slate-800"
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
            <span className="text-[11px] text-slate-500">
              No private files uploaded yet
            </span>
          )}

          <Link
            href="/files"
            className="text-[11px] text-purple-700 hover:text-purple-800 underline"
          >
            {files.length > 0 ? "Manage Files" : "Upload File →"}
          </Link>
        </div>

        <p className="text-[11px] text-slate-500">
          Topic-grounded tutor for <span className="text-purple-700">{topicName}</span>.
          Avoid sharing personal details (phone, roll no., email).
        </p>
      </div>

      {/* Chat Thread */}
      <div className="rounded-xl border border-purple-100 bg-purple-50/70 p-3 min-h-[320px] max-h-[55vh] overflow-y-auto space-y-3">
        {loadingHistory ? (
          <p className="text-xs text-slate-500">Loading previous doubts...</p>
        ) : messages.length === 0 ? (
          <div className="space-y-3 py-2">
            <p className="text-xs text-slate-500">
              Ask any doubt in English or Telugu. Try a quick starter:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => sendMessage(prompt)}
                  className="rounded-lg border border-purple-500/25 bg-white px-2.5 py-1.5 text-[11px] text-purple-800 hover:border-purple-400/50 hover:bg-purple-100/80 text-left transition"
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
                      : "border border-purple-500/25 bg-white w-full"
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <FormattedMessage content={msg.content} />
                  )}

                  {!isUser && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-purple-100 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-medium text-emerald-300">
                        Cited from your files:
                      </span>
                      {msg.citations.map((c, idx) => (
                        <span
                          key={`${c.filename}-${c.page_number}-${idx}`}
                          className="rounded-md border border-emerald-500/35 bg-emerald-950/40 px-1.5 py-0.5 font-mono text-[10px] text-emerald-800"
                        >
                          {formatCitationChip(c)}
                        </span>
                      ))}
                    </div>
                  )}

                  {!isUser && (
                    <div className="mt-2 pt-2 border-t border-purple-100 flex items-center justify-between gap-2 text-[10px] text-slate-500">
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
                            className="text-slate-500 hover:text-amber-300 transition"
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
                        className="flex-1 rounded-md border border-purple-200 bg-[#f6f3ff] px-2 py-1 text-[11px] text-[#140d29]"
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
          <div className="rounded-xl border border-purple-100 bg-white px-3.5 py-2.5 text-xs text-purple-700 animate-pulse">
            {useMyFiles && files.length > 0
              ? "Searching your uploaded files & preparing cited answer..."
              : "Thinking..."}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-50 p-3 text-xs text-red-700 space-y-1">
          <p>{error}</p>
          {error.toLowerCase().includes("settings") && (
            <Link href="/settings" className="underline text-purple-700">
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
          className="flex-1 rounded-lg border border-purple-200 bg-[#f6f3ff] px-3 py-2 text-xs text-[#140d29] placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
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
