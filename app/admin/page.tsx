"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface TopicNote {
  id: string;
  topic_id: string;
  definition: string;
  key_points: string[];
  worked_example: string | null;
  exam_priority: string;
  status: string;
  source_refs?: string[];
}

interface TopicQuiz {
  id: string;
  topic_id: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  status: string;
}

interface ReviewItem {
  topic_id: string;
  topic_name: string;
  unit_title: string;
  subject_code: string;
  subject_name: string;
  overall_status: "draft" | "approved";
  note: TopicNote | null;
  quizzes: TopicQuiz[];
}

export default function AdminReviewPage() {
  const router = useRouter();
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [filter, setFilter] = useState<"draft" | "all">("draft");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadReview() {
    setLoading(true);
    setError("");
    try {
      const res = await api("/admin/review");
      if (!res.ok) {
        setError(`Error ${res.status}: ${await res.text()}`);
        return;
      }
      const data = await res.json();
      setItems(data.items || []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReview();
  }, []);

  function updateLocalNote(topicId: string, patch: Partial<TopicNote>) {
    setItems((prev) =>
      prev.map((item) =>
        item.topic_id === topicId && item.note
          ? { ...item, note: { ...item.note, ...patch } }
          : item
      )
    );
  }

  function updateLocalQuiz(topicId: string, quizId: string, patch: Partial<TopicQuiz>) {
    setItems((prev) =>
      prev.map((item) =>
        item.topic_id === topicId
          ? {
              ...item,
              quizzes: item.quizzes.map((q) => (q.id === quizId ? { ...q, ...patch } : q)),
            }
          : item
      )
    );
  }

  async function saveNote(item: ReviewItem) {
    if (!item.note) return;
    setBusyId(`note-${item.topic_id}`);
    setToast("");
    try {
      const res = await api(`/admin/topics/${item.topic_id}/note`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          definition: item.note.definition,
          key_points: item.note.key_points,
          worked_example: item.note.worked_example,
          exam_priority: item.note.exam_priority,
        }),
      });
      if (!res.ok) {
        setToast(`Failed to save note (${res.status})`);
        return;
      }
      setToast(`Saved notes for "${item.topic_name}".`);
    } finally {
      setBusyId(null);
    }
  }

  async function saveQuiz(quiz: TopicQuiz) {
    setBusyId(`quiz-${quiz.id}`);
    setToast("");
    try {
      const res = await api(`/admin/quizzes/${quiz.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: quiz.question,
          options: quiz.options,
          correct_index: quiz.correct_index,
          explanation: quiz.explanation,
        }),
      });
      if (!res.ok) {
        setToast(`Failed to save MCQ (${res.status})`);
        return;
      }
      setToast("Saved MCQ changes.");
    } finally {
      setBusyId(null);
    }
  }

  async function approveTopic(item: ReviewItem) {
    setBusyId(`approve-${item.topic_id}`);
    setToast("");
    try {
      const res = await api(`/admin/topics/${item.topic_id}/approve`, {
        method: "POST",
      });
      if (!res.ok) {
        setToast(`Approval failed (${res.status}): ${await res.text()}`);
        return;
      }
      setItems((prev) =>
        prev.map((x) =>
          x.topic_id === item.topic_id
            ? {
                ...x,
                overall_status: "approved",
                note: x.note ? { ...x.note, status: "approved" } : null,
                quizzes: x.quizzes.map((q) => ({ ...q, status: "approved" })),
              }
            : x
        )
      );
      setToast(`Approved & published "${item.topic_name}".`);
    } finally {
      setBusyId(null);
    }
  }

  const draftCount = items.filter((i) => i.overall_status === "draft").length;
  const approvedCount = items.filter((i) => i.overall_status === "approved").length;
  const visibleItems =
    filter === "draft" ? items.filter((i) => i.overall_status === "draft") : items;

  return (
    <main className="min-h-screen bg-[#090611] text-zinc-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-purple-200">
              skillbuild · Admin Review Queue
            </h1>
            <p className="text-sm text-zinc-400">
              Verify AI-seeded R23 notes &amp; MCQs before publishing to students
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => router.push("/dashboard")}
              className="rounded-lg border border-purple-500/30 px-3.5 py-2 text-xs text-purple-200 hover:bg-purple-500/10"
            >
              Dashboard
            </button>
            <button
              onClick={loadReview}
              className="rounded-lg border border-purple-500/30 px-3.5 py-2 text-xs text-zinc-200 hover:bg-purple-500/10"
            >
              Refresh
            </button>
          </div>
        </header>

        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-xl border border-purple-500/25 bg-[#120c22] p-4">
            <div className="text-xs text-zinc-400">Total Topics</div>
            <div className="text-2xl font-bold mt-1">{items.length}</div>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-[#1a130b] p-4">
            <div className="text-xs text-amber-300">Drafts Pending Review</div>
            <div className="text-2xl font-bold text-amber-200 mt-1">{draftCount}</div>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-[#0b1a14] p-4">
            <div className="text-xs text-emerald-300">Approved &amp; Live</div>
            <div className="text-2xl font-bold text-emerald-200 mt-1">{approvedCount}</div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <button
              onClick={() => setFilter("draft")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                filter === "draft"
                  ? "bg-purple-600 text-white"
                  : "border border-purple-500/30 text-zinc-300"
              }`}
            >
              Drafts ({draftCount})
            </button>
            <button
              onClick={() => setFilter("all")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                filter === "all"
                  ? "bg-purple-600 text-white"
                  : "border border-purple-500/30 text-zinc-300"
              }`}
            >
              All Topics ({items.length})
            </button>
          </div>
          {toast && <span className="text-xs text-purple-300">{toast}</span>}
        </div>

        {loading && <p className="text-sm text-zinc-400">Loading review queue...</p>}
        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200">
            {error}
          </div>
        )}

        {!loading && !error && visibleItems.length === 0 && (
          <div className="rounded-xl border border-emerald-500/30 bg-[#0b1a14] p-6 text-sm text-emerald-200">
            All topics are approved and live! Switch to &ldquo;All Topics&rdquo; to edit any published topic.
          </div>
        )}

        <div className="space-y-4">
          {visibleItems.map((item) => {
            const isOpen = expandedId === item.topic_id;
            return (
              <section
                key={item.topic_id}
                className="rounded-2xl border border-purple-500/25 bg-[#120c22] overflow-hidden"
              >
                <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-purple-300">
                      <span className="font-mono">{item.subject_code}</span>
                      <span>·</span>
                      <span>{item.unit_title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          item.overall_status === "approved"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {item.overall_status}
                      </span>
                    </div>
                    <h2 className="text-base font-semibold text-zinc-100 mt-1">
                      {item.topic_name}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setExpandedId(isOpen ? null : item.topic_id)}
                      className="rounded-lg border border-purple-500/30 px-3 py-1.5 text-xs text-purple-200 hover:bg-purple-500/10"
                    >
                      {isOpen ? "Close" : "Inspect & Edit"}
                    </button>
                    {item.overall_status !== "approved" && (
                      <button
                        disabled={busyId === `approve-${item.topic_id}`}
                        onClick={() => approveTopic(item)}
                        className="rounded-lg bg-purple-600 hover:bg-purple-500 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                      >
                        {busyId === `approve-${item.topic_id}` ? "Approving..." : "Approve & Publish"}
                      </button>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-purple-500/20 p-5 space-y-6 bg-[#0d081a]">
                    {item.note && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-purple-200">Study Notes</h3>
                          <button
                            disabled={busyId === `note-${item.topic_id}`}
                            onClick={() => saveNote(item)}
                            className="rounded-lg border border-purple-500/40 px-3 py-1 text-xs text-purple-200 hover:bg-purple-500/20"
                          >
                            {busyId === `note-${item.topic_id}` ? "Saving..." : "Save Note Edits"}
                          </button>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-xs text-zinc-400">Definition</span>
                          <textarea
                            rows={3}
                            value={item.note.definition}
                            onChange={(e) =>
                              updateLocalNote(item.topic_id, { definition: e.target.value })
                            }
                            className="w-full rounded-lg border border-purple-500/30 bg-[#090611] p-2.5 text-xs text-zinc-100"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs text-zinc-400">Key Points (one per line)</span>
                          <textarea
                            rows={5}
                            value={(item.note.key_points || []).join("\n")}
                            onChange={(e) =>
                              updateLocalNote(item.topic_id, {
                                key_points: e.target.value.split("\n"),
                              })
                            }
                            className="w-full rounded-lg border border-purple-500/30 bg-[#090611] p-2.5 text-xs text-zinc-100"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs text-zinc-400">Worked Example</span>
                          <textarea
                            rows={4}
                            value={item.note.worked_example || ""}
                            onChange={(e) =>
                              updateLocalNote(item.topic_id, { worked_example: e.target.value })
                            }
                            className="w-full rounded-lg border border-purple-500/30 bg-[#090611] p-2.5 text-xs text-zinc-100 font-mono"
                          />
                        </label>
                      </div>
                    )}

                    <div className="space-y-4">
                      <h3 className="text-sm font-semibold text-purple-200">
                        Practice MCQs ({item.quizzes.length})
                      </h3>
                      {item.quizzes.map((q, qIdx) => (
                        <div
                          key={q.id}
                          className="rounded-xl border border-purple-500/20 bg-[#120c22] p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-purple-300">
                              MCQ #{qIdx + 1}
                            </span>
                            <button
                              disabled={busyId === `quiz-${q.id}`}
                              onClick={() => saveQuiz(q)}
                              className="rounded-lg border border-purple-500/40 px-2.5 py-1 text-xs text-purple-200 hover:bg-purple-500/20"
                            >
                              {busyId === `quiz-${q.id}` ? "Saving..." : "Save MCQ"}
                            </button>
                          </div>

                          <input
                            type="text"
                            value={q.question}
                            onChange={(e) =>
                              updateLocalQuiz(item.topic_id, q.id, { question: e.target.value })
                            }
                            className="w-full rounded-lg border border-purple-500/30 bg-[#090611] p-2 text-xs text-zinc-100"
                          />

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {(q.options || []).map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-2">
                                <span
                                  className={`text-xs font-mono ${
                                    q.correct_index === oIdx
                                      ? "text-emerald-400 font-bold"
                                      : "text-zinc-400"
                                  }`}
                                >
                                  {String.fromCharCode(65 + oIdx)}.
                                </span>
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => {
                                    const next = [...q.options];
                                    next[oIdx] = e.target.value;
                                    updateLocalQuiz(item.topic_id, q.id, { options: next });
                                  }}
                                  className="w-full rounded-lg border border-purple-500/25 bg-[#090611] p-1.5 text-xs text-zinc-100"
                                />
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <label className="flex items-center gap-2 text-xs text-zinc-300">
                              Correct Option:
                              <select
                                value={q.correct_index}
                                onChange={(e) =>
                                  updateLocalQuiz(item.topic_id, q.id, {
                                    correct_index: Number(e.target.value),
                                  })
                                }
                                className="rounded-md border border-purple-500/30 bg-[#090611] px-2 py-1 text-xs text-emerald-300"
                              >
                                <option value={0}>A</option>
                                <option value={1}>B</option>
                                <option value={2}>C</option>
                                <option value={3}>D</option>
                              </select>
                            </label>
                            <input
                              type="text"
                              placeholder="Explanation"
                              value={q.explanation}
                              onChange={(e) =>
                                updateLocalQuiz(item.topic_id, q.id, {
                                  explanation: e.target.value,
                                })
                              }
                              className="flex-1 min-w-[220px] rounded-lg border border-purple-500/25 bg-[#090611] p-1.5 text-xs text-zinc-200"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </main>
  );
}
