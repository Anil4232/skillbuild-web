"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type MarkTier = 2 | 5 | 10;

type ExamPrompt = {
  marks_max: MarkTier;
  question: string;
};

type RubricRow = {
  criterion: string;
  awarded: number;
  max: number;
  comment: string;
};

type GradeResult = {
  attempt_id?: string | null;
  id?: string;
  topic_id: string;
  topic_name?: string;
  marks_max: MarkTier;
  marks_awarded: number;
  question?: string;
  student_answer?: string;
  rubric_breakdown: RubricRow[];
  missing_keywords: string[];
  strengths: string[];
  improvements: string[];
  model_outline: string;
  provider?: string | null;
  model?: string | null;
  created_at?: string;
};

type ExamGraderTabProps = {
  topicId: string;
  topicName: string;
};

const TARGET_WORDS: Record<MarkTier, string> = {
  2: "~40–70 words (definition + 1 key property or example)",
  5: "~150–250 words (definition + steps/formula + example)",
  10: "~350–500 words (detailed concept + worked example + pros/cons)",
};

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export default function ExamGraderTab({ topicId, topicName }: ExamGraderTabProps) {
  const [prompts, setPrompts] = useState<ExamPrompt[]>([]);
  const [marksMax, setMarksMax] = useState<MarkTier>(5);
  const [question, setQuestion] = useState("");
  const [studentAnswer, setStudentAnswer] = useState("");

  const [loadingInit, setLoadingInit] = useState(true);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState("");

  const [result, setResult] = useState<GradeResult | null>(null);
  const [history, setHistory] = useState<GradeResult[]>([]);
  const [showOutline, setShowOutline] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingInit(true);
      setError("");
      setResult(null);
      setStudentAnswer("");
      setShowOutline(false);

      try {
        const [pRes, hRes] = await Promise.all([
          api(`/exam/prompts/${topicId}`),
          api(`/exam/history?topic_id=${topicId}`),
        ]);
        if (!active) return;

        if (pRes.ok) {
          const pJson = await pRes.json();
          const list: ExamPrompt[] = pJson.prompts ?? [];
          setPrompts(list);
          const defaultFive = list.find((p) => p.marks_max === 5) ?? list[0];
          if (defaultFive) {
            setMarksMax(defaultFive.marks_max);
            setQuestion(defaultFive.question);
          }
        } else {
          setError(`Could not load starter prompts (${pRes.status})`);
        }

        if (hRes.ok) {
          const hJson = await hRes.json();
          setHistory(hJson.attempts ?? []);
        }
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : "Failed to load exam grader");
        }
      } finally {
        if (active) setLoadingInit(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [topicId]);

  function handleSelectMarks(tier: MarkTier) {
    setMarksMax(tier);
    const match = prompts.find((p) => p.marks_max === tier);
    if (match) {
      setQuestion(match.question);
    }
  }

  async function handleGrade(e: React.FormEvent) {
    e.preventDefault();
    if (grading) return;

    setError("");
    if (question.trim().length < 10) {
      setError("Question must be at least 10 characters.");
      return;
    }
    if (studentAnswer.trim().length < 15) {
      setError("Write at least a couple of sentences before grading.");
      return;
    }

    setGrading(true);
    setShowOutline(false);
    try {
      const res = await api("/exam/grade", {
        method: "POST",
        body: JSON.stringify({
          topic_id: topicId,
          marks_max: marksMax,
          question: question.trim(),
          student_answer: studentAnswer.trim(),
        }),
      });

      if (!res.ok) {
        let detail = `Grading failed (${res.status})`;
        try {
          const body = await res.json();
          if (body?.detail) detail = String(body.detail);
        } catch {
          detail = await res.text();
        }
        setError(detail);
        return;
      }

      const graded: GradeResult = await res.json();
      setResult(graded);
      setHistory((prev) => [
        {
          ...graded,
          id: graded.attempt_id ?? `local-${Date.now()}`,
          question: question.trim(),
          student_answer: studentAnswer.trim(),
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to grade answer");
    } finally {
      setGrading(false);
    }
  }

  const wordCount = countWords(studentAnswer);
  const pct = result
    ? Math.round((Number(result.marks_awarded) / Number(result.marks_max)) * 100)
    : 0;
  const scoreTone =
    pct >= 70
      ? "border-emerald-500/40 bg-emerald-950/25 text-emerald-200"
      : pct >= 45
        ? "border-amber-500/40 bg-amber-950/25 text-amber-200"
        : "border-red-500/40 bg-red-950/25 text-red-200";

  if (loadingInit) {
    return <p className="text-xs text-zinc-400">Loading R23 exam grader...</p>;
  }

  return (
    <div className="space-y-4">
      {/* Mark Weightage & Editable Question */}
      <form onSubmit={handleGrade} className="space-y-3">
        <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-purple-200">
              JNTUK R23 Mark Weightage
            </span>
            <div className="flex gap-1.5">
              {([2, 5, 10] as MarkTier[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleSelectMarks(tier)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    marksMax === tier
                      ? "bg-purple-600 text-white"
                      : "border border-purple-500/25 text-zinc-300 hover:bg-purple-500/10"
                  }`}
                >
                  {tier} Marks
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-zinc-400">
              Exam Question (editable — paste any previous R23 question for {topicName})
            </label>
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-lg border border-purple-500/30 bg-[#090611] px-3 py-2 text-xs text-zinc-100 focus:border-purple-400 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Your Written Answer</span>
              <span className="font-mono text-purple-300">{wordCount} words</span>
            </div>
            <textarea
              rows={6}
              value={studentAnswer}
              disabled={grading}
              onChange={(e) => setStudentAnswer(e.target.value)}
              placeholder={`Write your ${marksMax}-mark exam answer here...\nRecommended: ${TARGET_WORDS[marksMax]}`}
              className="w-full rounded-lg border border-purple-500/30 bg-[#090611] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
            />
            <p className="text-[10px] text-zinc-500">
              Target length: {TARGET_WORDS[marksMax]}
            </p>
          </div>

          <button
            type="submit"
            disabled={grading || studentAnswer.trim().length < 15}
            className="w-full rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white transition"
          >
            {grading
              ? "Evaluating against JNTUK R23 rubric..."
              : `Grade My ${marksMax}-Mark Answer`}
          </button>
        </div>
      </form>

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

      {/* Graded Rubric Report */}
      {result && (
        <div className="rounded-xl border border-purple-500/30 bg-[#0d0819] p-4 space-y-3.5">
          <div className={`rounded-lg border p-3 flex items-center justify-between ${scoreTone}`}>
            <div>
              <p className="text-[11px] opacity-80">Evaluated Score</p>
              <p className="text-lg font-semibold">
                {result.marks_awarded} / {result.marks_max} Marks ({pct}%)
              </p>
            </div>
            {result.model && (
              <span className="text-[10px] font-mono opacity-80">
                via {result.provider === "gemini_byok" ? "Personal Gemini" : result.model}
              </span>
            )}
          </div>

          {/* Rubric Breakdown */}
          {result.rubric_breakdown?.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-purple-200">
                Rubric Breakdown
              </p>
              <div className="space-y-1.5">
                {result.rubric_breakdown.map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-purple-500/20 bg-[#120c22] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-100">{row.criterion}</span>
                      <span className="font-mono text-purple-300 shrink-0">
                        {row.awarded}/{row.max}
                      </span>
                    </div>
                    {row.comment && (
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        {row.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing Keywords */}
          {result.missing_keywords?.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-amber-200">
                Missing R23 Keywords
              </p>
              <div className="flex flex-wrap gap-1.5">
                {result.missing_keywords.map((kw, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-amber-500/35 bg-amber-950/35 px-2 py-0.5 text-[11px] text-amber-200"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Strengths & Improvements */}
          <div className="grid sm:grid-cols-2 gap-2.5">
            {result.strengths?.length > 0 && (
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-2.5 space-y-1">
                <p className="text-[11px] font-semibold text-emerald-300">Strengths</p>
                <ul className="space-y-1 list-disc pl-4 text-[11px] text-zinc-300">
                  {result.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.improvements?.length > 0 && (
              <div className="rounded-lg border border-purple-500/25 bg-purple-950/20 p-2.5 space-y-1">
                <p className="text-[11px] font-semibold text-purple-200">
                  How to Reach Full Marks
                </p>
                <ul className="space-y-1 list-disc pl-4 text-[11px] text-zinc-300">
                  {result.improvements.map((imp, idx) => (
                    <li key={idx}>{imp}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Model Answer Outline */}
          {result.model_outline && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowOutline((v) => !v)}
                className="text-[11px] font-medium text-purple-300 hover:text-purple-200 underline"
              >
                {showOutline
                  ? "Hide Model R23 Answer Outline"
                  : "Show Model R23 Answer Outline →"}
              </button>
              {showOutline && (
                <div className="mt-2 rounded-lg border border-purple-500/25 bg-[#120c22] p-3 text-xs text-zinc-200 whitespace-pre-line leading-relaxed">
                  {result.model_outline}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Past Graded Attempts for This Topic */}
      {history.length > 0 && (
        <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-3.5 space-y-2">
          <p className="text-[11px] font-semibold text-purple-200">
            Past Attempts on This Topic ({history.length})
          </p>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {history.map((att, idx) => (
              <button
                key={att.id ?? att.attempt_id ?? idx}
                type="button"
                onClick={() => {
                  setResult(att);
                  setShowOutline(false);
                }}
                className="w-full flex items-center justify-between gap-2 rounded-lg border border-purple-500/15 bg-[#120c22] px-3 py-2 text-left hover:border-purple-400/40 transition"
              >
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-200 truncate">
                    {att.question || topicName}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {att.marks_max}M Question
                    {att.created_at
                      ? ` · ${new Date(att.created_at).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-purple-500/35 bg-purple-950/50 px-2 py-0.5 font-mono text-[10px] text-purple-200">
                  {att.marks_awarded}/{att.marks_max}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
