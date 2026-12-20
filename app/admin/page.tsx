"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, supabase } from "@/lib/api";

type NoteData = {
  definition?: string;
  key_points?: string[];
  worked_example?: string | null;
  exam_priority?: string;
  status?: string;
};

type QuizData = {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation?: string;
  status?: string;
};

type ReviewItem = {
  topic_id: string;
  topic_name: string;
  unit_title: string;
  subject_code: string;
  subject_name: string;
  overall_status: "approved" | "draft";
  note: NoteData | null;
  quizzes: QuizData[];
};

type TutorReport = {
  id: string;
  message_id: string;
  reason: string;
  created_at?: string;
  topic_id?: string | null;
  topic_name: string;
  message_content?: string | null;
  provider?: string | null;
  model?: string | null;
  mode?: string | null;
};

type CacheEntry = {
  id: string;
  topic_id?: string | null;
  topic_name: string;
  mode: string;
  question_text: string;
  answer_text: string;
  provider?: string | null;
  model?: string | null;
  hit_count?: number | null;
  created_at?: string;
};

export default function AdminPage() {
  const router = useRouter();

  const [tab, setTab] = useState<"content" | "reports" | "cache">("content");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Tab 1: Content Review
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "approved">("all");
  const [expandedTopicId, setExpandedTopicId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<{
    definition: string;
    keyPointsText: string;
    worked_example: string;
    exam_priority: string;
  }>({
    definition: "",
    keyPointsText: "",
    worked_example: "",
    exam_priority: "High",
  });
  const [quizDrafts, setQuizDrafts] = useState<Record<string, QuizData>>({});
  const [busyKey, setBusyKey] = useState("");

  // Tab 2: Tutor Reports
  const [reports, setReports] = useState<TutorReport[]>([]);

  // Tab 3: Semantic Cache
  const [cacheEntries, setCacheEntries] = useState<CacheEntry[]>([]);
  const [cacheSearch, setCacheSearch] = useState("");

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const reviewRes = await api("/admin/review");
      if (reviewRes.status === 403) {
        setForbidden(true);
        return;
      }
      if (!reviewRes.ok) {
        setError(`Failed to load admin review (${reviewRes.status}): ${await reviewRes.text()}`);
        return;
      }
      const reviewJson = await reviewRes.json();
      setItems(reviewJson.items ?? []);

      const [repRes, cacheRes] = await Promise.all([
        api("/admin/reports"),
        api("/admin/cache"),
      ]);
      if (repRes.ok) {
        const repJson = await repRes.json();
        setReports(repJson.reports ?? []);
      }
      if (cacheRes.ok) {
        const cacheJson = await cacheRes.json();
        setCacheEntries(cacheJson.entries ?? []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load admin dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.push("/");
        return;
      }
      await loadAllAdminData();
    }
    init();
  }, [router, loadAllAdminData]);

  function toggleExpand(item: ReviewItem) {
    if (expandedTopicId === item.topic_id) {
      setExpandedTopicId(null);
      return;
    }
    setExpandedTopicId(item.topic_id);
    setNotice("");
    setNoteDraft({
      definition: item.note?.definition ?? "",
      keyPointsText: (item.note?.key_points ?? []).join("\n"),
      worked_example: item.note?.worked_example ?? "",
      exam_priority: item.note?.exam_priority ?? "High",
    });
    const nextQ: Record<string, QuizData> = {};
    for (const q of item.quizzes) {
      nextQ[q.id] = {
        ...q,
        options: Array.isArray(q.options) ? [...q.options] : ["", "", "", ""],
        explanation: q.explanation ?? "",
      };
    }
    setQuizDrafts(nextQ);
  }

  async function saveNote(topicId: string) {
    setBusyKey(`note-${topicId}`);
    setNotice("");
    setError("");
    try {
      const res = await api(`/admin/topics/${topicId}/note`, {
        method: "PUT",
        body: JSON.stringify({
          definition: noteDraft.definition,
          key_points: noteDraft.keyPointsText
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
          worked_example: noteDraft.worked_example.trim() || null,
          exam_priority: noteDraft.exam_priority,
        }),
      });
      if (!res.ok) {
        setError(`Save note failed (${res.status}): ${await res.text()}`);
        return;
      }
      setNotice("Saved study note changes.");
      await loadAllAdminData();
    } finally {
      setBusyKey("");
    }
  }

  async function saveQuiz(quizId: string) {
    const draft = quizDrafts[quizId];
    if (!draft) return;
    setBusyKey(`quiz-${quizId}`);
    setNotice("");
    setError("");
    try {
      const res = await api(`/admin/quizzes/${quizId}`, {
        method: "PUT",
        body: JSON.stringify({
          question: draft.question,
          options: draft.options,
          correct_index: Number(draft.correct_index),
          explanation: draft.explanation ?? "",
        }),
      });
      if (!res.ok) {
        setError(`Save quiz failed (${res.status}): ${await res.text()}`);
        return;
      }
      setNotice("Saved MCQ changes.");
      await loadAllAdminData();
    } finally {
      setBusyKey("");
    }
  }

  async function approveTopic(topicId: string) {
    setBusyKey(`approve-${topicId}`);
    setNotice("");
    setError("");
    try {
      const res = await api(`/admin/topics/${topicId}/approve`, {
        method: "POST",
      });
      if (!res.ok) {
        setError(`Approve failed (${res.status}): ${await res.text()}`);
        return;
      }
      setNotice("Topic approved and published to all student accounts.");
      await loadAllAdminData();
    } finally {
      setBusyKey("");
    }
  }

  async function dismissReport(reportId: string) {
    setBusyKey(`report-${reportId}`);
    setNotice("");
    setError("");
    try {
      const res = await api(`/admin/reports/${reportId}`, { method: "DELETE" });
      if (!res.ok) {
        setError(`Failed to dismiss report (${res.status}): ${await res.text()}`);
        return;
      }
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      setNotice("Dismissed tutor report.");
    } finally {
      setBusyKey("");
    }
  }

  async function deleteCacheEntry(cacheId: string) {
    setBusyKey(`cache-${cacheId}`);
    setNotice("");
    setError("");
    try {
      const res = await api(`/admin/cache/${cacheId}`, { method: "DELETE" });
      if (!res.ok) {
        setError(`Failed to delete cache entry (${res.status}): ${await res.text()}`);
        return;
      }
      setCacheEntries((prev) => prev.filter((c) => c.id !== cacheId));
      setNotice("Deleted semantic cache entry.");
    } finally {
      setBusyKey("");
    }
  }

  const draftCount = items.filter((i) => i.overall_status === "draft").length;
  const approvedCount = items.filter((i) => i.overall_status === "approved").length;

  const filteredItems = items.filter((item) => {
    if (statusFilter === "all") return true;
    return item.overall_status === statusFilter;
  });

  const qSearch = cacheSearch.trim().toLowerCase();
  const filteredCache = cacheEntries.filter((entry) => {
    if (!qSearch) return true;
    return (
      entry.question_text.toLowerCase().includes(qSearch) ||
      entry.answer_text.toLowerCase().includes(qSearch) ||
      entry.topic_name.toLowerCase().includes(qSearch)
    );
  });

  return (
    <main className="min-h-screen bg-[#090611] text-zinc-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-amber-200">
              skillbuild · Admin Console
            </h1>
            <p className="text-sm text-zinc-400">
              Approve R23 syllabus content, review flagged tutor answers &amp; manage semantic cache
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadAllAdminData}
              disabled={loading}
              className="rounded-lg border border-purple-500/30 px-3 py-1.5 text-xs text-purple-200 hover:bg-purple-500/10 disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <button
              onClick={() => router.push("/dashboard")}
              className="rounded-lg border border-purple-500/30 px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-purple-500/10"
            >
              ← Dashboard
            </button>
          </div>
        </header>

        {forbidden ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-950/25 p-6 space-y-3">
            <h2 className="text-base font-semibold text-red-200">Access Restricted (403)</h2>
            <p className="text-xs text-zinc-300">
              This console requires an <span className="font-mono text-amber-300">admin</span> or{" "}
              <span className="font-mono text-amber-300">reviewer</span> role.
            </p>
          </div>
        ) : (
          <>
            {/* Top Summary Metrics */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="rounded-xl border border-amber-500/30 bg-[#120c22] p-4">
                <p className="text-xs text-zinc-400">Drafts Pending Review</p>
                <p className="text-2xl font-semibold text-amber-200">{draftCount}</p>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-[#120c22] p-4">
                <p className="text-xs text-zinc-400">Approved Topics</p>
                <p className="text-2xl font-semibold text-emerald-200">
                  {approvedCount}/{items.length}
                </p>
              </div>
              <div className="rounded-xl border border-purple-500/30 bg-[#120c22] p-4">
                <p className="text-xs text-zinc-400">Open Tutor Reports</p>
                <p className="text-2xl font-semibold text-purple-200">{reports.length}</p>
              </div>
              <div className="rounded-xl border border-purple-500/30 bg-[#120c22] p-4">
                <p className="text-xs text-zinc-400">Semantic Cache Entries</p>
                <p className="text-2xl font-semibold text-purple-200">{cacheEntries.length}</p>
              </div>
            </div>

            {/* Section Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-purple-500/20 pb-3">
              <button
                onClick={() => setTab("content")}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  tab === "content"
                    ? "bg-purple-600 text-white"
                    : "border border-purple-500/25 text-zinc-300 hover:bg-purple-500/10"
                }`}
              >
                Content Review ({draftCount} pending)
              </button>
              <button
                onClick={() => setTab("reports")}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  tab === "reports"
                    ? "bg-purple-600 text-white"
                    : "border border-purple-500/25 text-zinc-300 hover:bg-purple-500/10"
                }`}
              >
                Tutor Reports ({reports.length})
              </button>
              <button
                onClick={() => setTab("cache")}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  tab === "cache"
                    ? "bg-purple-600 text-white"
                    : "border border-purple-500/25 text-zinc-300 hover:bg-purple-500/10"
                }`}
              >
                Semantic Cache ({cacheEntries.length})
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3.5 text-xs text-red-200 break-words">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3.5 text-xs text-emerald-200">
                {notice}
              </div>
            )}

            {loading ? (
              <p className="text-xs text-zinc-400">Loading admin data...</p>
            ) : tab === "content" ? (
              <div className="space-y-4">
                <div className="flex gap-2">
                  {(["all", "draft", "approved"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setStatusFilter(f)}
                      className={`rounded-lg px-3 py-1 text-xs capitalize transition ${
                        statusFilter === f
                          ? "bg-purple-600/80 text-white"
                          : "border border-purple-500/25 text-zinc-300 hover:bg-purple-500/10"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  {filteredItems.map((item) => {
                    const isOpen = expandedTopicId === item.topic_id;
                    const isApproved = item.overall_status === "approved";

                    return (
                      <div
                        key={item.topic_id}
                        className="rounded-2xl border border-purple-500/25 bg-[#120c22] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="text-[11px] text-purple-300">
                              {item.subject_code} · {item.unit_title}
                            </p>
                            <p className="text-sm font-medium text-zinc-100">
                              {item.topic_name}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${
                                isApproved
                                  ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                                  : "border-amber-500/40 bg-amber-950/40 text-amber-200"
                              }`}
                            >
                              {isApproved ? "Approved" : "Draft"}
                            </span>
                            <button
                              onClick={() => toggleExpand(item)}
                              className="rounded-lg border border-purple-500/30 px-3 py-1 text-xs text-purple-200 hover:bg-purple-500/10"
                            >
                              {isOpen ? "Hide Editor" : "Inspect / Edit"}
                            </button>
                            {!isApproved && (
                              <button
                                disabled={busyKey === `approve-${item.topic_id}`}
                                onClick={() => approveTopic(item.topic_id)}
                                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-1 text-xs font-medium text-white"
                              >
                                {busyKey === `approve-${item.topic_id}`
                                  ? "Approving..."
                                  : "Approve Topic"}
                              </button>
                            )}
                          </div>
                        </div>

                        {isOpen && (
                          <div className="pt-3 border-t border-purple-500/20 space-y-5">
                            {/* Note Editor */}
                            <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-4 space-y-3">
                              <div className="flex items-center justify-between">
                                <h3 className="text-xs font-semibold text-purple-200">
                                  Study Note
                                </h3>
                                <select
                                  value={noteDraft.exam_priority}
                                  onChange={(e) =>
                                    setNoteDraft((d) => ({
                                      ...d,
                                      exam_priority: e.target.value,
                                    }))
                                  }
                                  className="rounded-md border border-purple-500/30 bg-[#090611] px-2 py-1 text-xs text-zinc-200"
                                >
                                  <option value="High">High Priority</option>
                                  <option value="Medium">Medium Priority</option>
                                  <option value="Low">Low Priority</option>
                                </select>
                              </div>

                              <textarea
                                rows={3}
                                value={noteDraft.definition}
                                onChange={(e) =>
                                  setNoteDraft((d) => ({ ...d, definition: e.target.value }))
                                }
                                placeholder="Definition"
                                className="w-full rounded-lg border border-purple-500/25 bg-[#090611] p-2.5 text-xs text-zinc-100"
                              />
                              <textarea
                                rows={4}
                                value={noteDraft.keyPointsText}
                                onChange={(e) =>
                                  setNoteDraft((d) => ({
                                    ...d,
                                    keyPointsText: e.target.value,
                                  }))
                                }
                                placeholder="Key points (one per line)"
                                className="w-full rounded-lg border border-purple-500/25 bg-[#090611] p-2.5 text-xs text-zinc-100"
                              />
                              <textarea
                                rows={3}
                                value={noteDraft.worked_example}
                                onChange={(e) =>
                                  setNoteDraft((d) => ({
                                    ...d,
                                    worked_example: e.target.value,
                                  }))
                                }
                                placeholder="Worked example (optional)"
                                className="w-full rounded-lg border border-purple-500/25 bg-[#090611] p-2.5 text-xs text-zinc-100"
                              />

                              <div className="flex gap-2">
                                <button
                                  disabled={busyKey === `note-${item.topic_id}`}
                                  onClick={() => saveNote(item.topic_id)}
                                  className="rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-3.5 py-1.5 text-xs font-medium text-white"
                                >
                                  {busyKey === `note-${item.topic_id}`
                                    ? "Saving..."
                                    : "Save Note"}
                                </button>
                                <button
                                  disabled={busyKey === `approve-${item.topic_id}`}
                                  onClick={() => approveTopic(item.topic_id)}
                                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3.5 py-1.5 text-xs font-medium text-white"
                                >
                                  Approve Topic
                                </button>
                              </div>
                            </div>

                            {/* Quiz Editors */}
                            {item.quizzes.length > 0 && (
                              <div className="space-y-3">
                                <h3 className="text-xs font-semibold text-purple-200">
                                  Practice MCQs ({item.quizzes.length})
                                </h3>
                                {item.quizzes.map((q, qIdx) => {
                                  const qd = quizDrafts[q.id] ?? q;
                                  return (
                                    <div
                                      key={q.id}
                                      className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-3.5 space-y-2.5"
                                    >
                                      <p className="text-[11px] text-zinc-400">
                                        Question #{qIdx + 1}
                                      </p>
                                      <input
                                        type="text"
                                        value={qd.question}
                                        onChange={(e) =>
                                          setQuizDrafts((prev) => ({
                                            ...prev,
                                            [q.id]: { ...qd, question: e.target.value },
                                          }))
                                        }
                                        className="w-full rounded-lg border border-purple-500/25 bg-[#090611] px-2.5 py-1.5 text-xs text-zinc-100"
                                      />
                                      <div className="grid sm:grid-cols-2 gap-2">
                                        {qd.options.map((opt, optIdx) => (
                                          <input
                                            key={optIdx}
                                            type="text"
                                            value={opt}
                                            onChange={(e) => {
                                              const nextOpts = [...qd.options];
                                              nextOpts[optIdx] = e.target.value;
                                              setQuizDrafts((prev) => ({
                                                ...prev,
                                                [q.id]: { ...qd, options: nextOpts },
                                              }));
                                            }}
                                            className="rounded-lg border border-purple-500/20 bg-[#090611] px-2.5 py-1.5 text-xs text-zinc-200"
                                          />
                                        ))}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-3">
                                        <label className="text-[11px] text-zinc-400">
                                          Correct Option:
                                          <select
                                            value={qd.correct_index}
                                            onChange={(e) =>
                                              setQuizDrafts((prev) => ({
                                                ...prev,
                                                [q.id]: {
                                                  ...qd,
                                                  correct_index: Number(e.target.value),
                                                },
                                              }))
                                            }
                                            className="ml-2 rounded-md border border-purple-500/30 bg-[#090611] px-2 py-1 text-xs text-zinc-100"
                                          >
                                            <option value={0}>Option A (0)</option>
                                            <option value={1}>Option B (1)</option>
                                            <option value={2}>Option C (2)</option>
                                            <option value={3}>Option D (3)</option>
                                          </select>
                                        </label>
                                        <button
                                          disabled={busyKey === `quiz-${q.id}`}
                                          onClick={() => saveQuiz(q.id)}
                                          className="rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-3 py-1 text-xs font-medium text-white"
                                        >
                                          {busyKey === `quiz-${q.id}`
                                            ? "Saving..."
                                            : "Save MCQ"}
                                        </button>
                                      </div>
                                      <input
                                        type="text"
                                        value={qd.explanation ?? ""}
                                        onChange={(e) =>
                                          setQuizDrafts((prev) => ({
                                            ...prev,
                                            [q.id]: { ...qd, explanation: e.target.value },
                                          }))
                                        }
                                        placeholder="Explanation"
                                        className="w-full rounded-lg border border-purple-500/20 bg-[#090611] px-2.5 py-1.5 text-xs text-zinc-300"
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : tab === "reports" ? (
              <div className="space-y-3">
                {reports.length === 0 ? (
                  <div className="rounded-2xl border border-purple-500/20 bg-[#120c22] p-6 text-xs text-zinc-400">
                    No open tutor reports. Whenever a student clicks{" "}
                    <span className="text-amber-300">Report issue</span> in Ask AI Tutor, it will appear here.
                  </div>
                ) : (
                  reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-2xl border border-amber-500/30 bg-[#120c22] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-amber-200">
                            {rep.topic_name}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {rep.created_at
                              ? new Date(rep.created_at).toLocaleString()
                              : ""}
                            {rep.model ? ` · ${rep.model}` : ""}
                            {rep.mode ? ` · ${rep.mode}` : ""}
                          </p>
                        </div>
                        <button
                          disabled={busyKey === `report-${rep.id}`}
                          onClick={() => dismissReport(rep.id)}
                          className="rounded-lg border border-red-500/35 px-3 py-1.5 text-xs text-red-200 hover:bg-red-950/40 disabled:opacity-50"
                        >
                          {busyKey === `report-${rep.id}` ? "Dismissing..." : "Dismiss Report"}
                        </button>
                      </div>

                      <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 p-2.5 text-xs text-amber-100">
                        <strong>Student Reason:</strong> {rep.reason}
                      </div>

                      {rep.message_content && (
                        <div className="rounded-lg border border-purple-500/20 bg-[#0d0819] p-3 text-xs text-zinc-300 max-h-48 overflow-y-auto whitespace-pre-wrap">
                          {rep.message_content}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  type="text"
                  value={cacheSearch}
                  onChange={(e) => setCacheSearch(e.target.value)}
                  placeholder="Filter cached Q&A by topic, question, or answer..."
                  className="w-full rounded-xl border border-purple-500/30 bg-[#120c22] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                />

                {filteredCache.length === 0 ? (
                  <div className="rounded-2xl border border-purple-500/20 bg-[#120c22] p-6 text-xs text-zinc-400">
                    No semantic cache entries match this filter.
                  </div>
                ) : (
                  filteredCache.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-purple-500/25 bg-[#120c22] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <p className="text-xs font-medium text-purple-200">
                            {entry.topic_name}
                            {entry.mode ? ` · ${entry.mode}` : ""}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {entry.model || entry.provider || "cached"}
                            {entry.hit_count !== null && entry.hit_count !== undefined
                              ? ` · ${entry.hit_count} hits`
                              : ""}
                            {entry.created_at
                              ? ` · ${new Date(entry.created_at).toLocaleString()}`
                              : ""}
                          </p>
                        </div>
                        <button
                          disabled={busyKey === `cache-${entry.id}`}
                          onClick={() => deleteCacheEntry(entry.id)}
                          className="rounded-lg border border-red-500/35 px-3 py-1.5 text-xs text-red-200 hover:bg-red-950/40 disabled:opacity-50"
                        >
                          {busyKey === `cache-${entry.id}` ? "Deleting..." : "Delete Entry"}
                        </button>
                      </div>

                      <p className="text-xs font-medium text-zinc-100">
                        Q: {entry.question_text}
                      </p>
                      <div className="rounded-lg border border-purple-500/15 bg-[#0d0819] p-2.5 text-xs text-zinc-300 max-h-40 overflow-y-auto whitespace-pre-wrap">
                        {entry.answer_text}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
