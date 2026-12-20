"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, supabase } from "@/lib/api";
import TutorTab from "@/components/TutorTab";
import ExamGraderTab from "@/components/ExamGraderTab";

type Row = Record<string, any>;

type CatalogData = {
  subjects: Row[];
  units: Row[];
  topics: Row[];
};

type SelectedTopic = {
  topic: Row;
  unit: Row;
  subject: Row;
};

type TopicNote = {
  definition: string;
  key_points: string[];
  worked_example?: string | null;
  exam_priority?: string;
};

type TopicQuiz = {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation?: string | null;
};

type TopicContent = {
  notes: TopicNote | null;
  quizzes: TopicQuiz[];
};

type ProgressRecord = {
  topic_id: string;
  completed: boolean;
  quiz_score?: number | null;
  quiz_total?: number | null;
};

function isWeakTopic(prog?: ProgressRecord): boolean {
  if (!prog || !prog.quiz_total || prog.quiz_total <= 0) return false;
  return (prog.quiz_score ?? 0) / prog.quiz_total < 0.7;
}

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<CatalogData | null>(null);
  const [error, setError] = useState<string>("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<SelectedTopic | null>(null);
  const [activeTab, setActiveTab] = useState<"notes" | "quiz" | "tutor" | "exam">("notes");

  const [content, setContent] = useState<TopicContent | null>(null);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState("");
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const [progressMap, setProgressMap] = useState<Record<string, ProgressRecord>>({});
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressMessage, setProgressMessage] = useState("");

  useEffect(() => {
    async function load() {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        router.push("/");
        return;
      }

      const [catalogRes, progressRes, profileRes] = await Promise.all([
        api("/catalog"),
        api("/me/progress"),
        api("/me/profile"),
      ]);

      if (profileRes.ok) {
        const profJson = await profileRes.json();
        const role = profJson?.profile?.role;
        setIsAdmin(role === "admin" || role === "reviewer");
      }

      if (!catalogRes.ok) {
        setError(`Error ${catalogRes.status}: ${await catalogRes.text()}`);
        return;
      }
      const json: CatalogData = await catalogRes.json();
      setData(json);
      if (json.subjects.length > 0) {
        setSelectedSubjectId(String(json.subjects[0].id ?? json.subjects[0].code ?? "0"));
      }

      if (progressRes.ok) {
        const pJson: { progress: ProgressRecord[] } = await progressRes.json();
        const nextMap: Record<string, ProgressRecord> = {};
        for (const row of pJson.progress ?? []) {
          nextMap[String(row.topic_id)] = row;
        }
        setProgressMap(nextMap);
      }
    }
    load();
  }, [router]);

  async function openTopic(item: SelectedTopic) {
    setSelectedTopic(item);
    setActiveTab("notes");
    setContent(null);
    setContentError("");
    setProgressMessage("");
    setAnswers({});
    setContentLoading(true);

    try {
      const res = await api(`/topics/${item.topic.id}/content`);
      if (!res.ok) {
        setContentError(`Error ${res.status}: ${await res.text()}`);
      } else {
        setContent(await res.json());
      }
    } catch (err) {
      setContentError(err instanceof Error ? err.message : "Failed to load topic content");
    } finally {
      setContentLoading(false);
    }
  }

  async function saveTopicProgress(
    topicId: string,
    nextCompleted: boolean,
    customMessage?: string
  ) {
    setSavingProgress(true);
    setProgressMessage("");

    const quizzes = content?.quizzes ?? [];
    const existing = progressMap[topicId];
    const hasQuizAnswers = quizzes.length > 0 && Object.keys(answers).length > 0;
    const quizTotal = hasQuizAnswers ? quizzes.length : existing?.quiz_total ?? null;
    const quizScore = hasQuizAnswers
      ? quizzes.filter((q) => answers[q.id] === q.correct_index).length
      : existing?.quiz_score ?? null;

    try {
      const res = await api("/me/progress", {
        method: "PUT",
        body: JSON.stringify({
          topic_id: topicId,
          completed: nextCompleted,
          quiz_score: quizScore,
          quiz_total: quizTotal,
        }),
      });
      if (!res.ok) {
        setProgressMessage(`Error ${res.status}: ${await res.text()}`);
        return;
      }

      const nextRow: ProgressRecord = {
        topic_id: topicId,
        completed: nextCompleted,
        quiz_score: quizScore,
        quiz_total: quizTotal,
      };
      setProgressMap((prev) => ({ ...prev, [topicId]: nextRow }));
      setProgressMessage(
        customMessage ??
          (nextCompleted ? "Marked as completed." : "Marked as incomplete.")
      );
    } catch (err) {
      setProgressMessage(err instanceof Error ? err.message : "Failed to save progress");
    } finally {
      setSavingProgress(false);
    }
  }

  function getUnitsForSubject(subj: Row): Row[] {
    if (!data) return [];
    const key = subj.id ?? subj.code;
    return data.units.filter(
      (u) =>
        (u.subject_id !== undefined && u.subject_id === key) ||
        (u.subject_code !== undefined && u.subject_code === subj.code)
    );
  }

  function getTopicsForUnit(unit: Row): Row[] {
    if (!data) return [];
    const key = unit.id;
    return data.topics.filter(
      (t) => t.unit_id !== undefined && t.unit_id === key
    );
  }

  function getSubjectProgress(subj: Row): { done: number; total: number } {
    const uList = getUnitsForSubject(subj);
    let done = 0;
    let total = 0;
    for (const u of uList) {
      const tList = getTopicsForUnit(u);
      total += tList.length;
      for (const t of tList) {
        if (progressMap[String(t.id)]?.completed) done += 1;
      }
    }
    return { done, total };
  }

  const activeSubject = data?.subjects.find(
    (s, idx) => String(s.id ?? s.code ?? idx) === selectedSubjectId
  );
  const activeUnits = activeSubject ? getUnitsForSubject(activeSubject) : [];

  const completedCount = data
    ? data.topics.filter((t) => progressMap[String(t.id)]?.completed).length
    : 0;

  const weakTopics: SelectedTopic[] = [];
  if (data) {
    const unitById: Record<string, Row> = {};
    for (const u of data.units) unitById[String(u.id)] = u;
    const subjById: Record<string, Row> = {};
    for (const s of data.subjects) subjById[String(s.id)] = s;

    for (const topic of data.topics) {
      const prog = progressMap[String(topic.id)];
      if (isWeakTopic(prog)) {
        const unit = unitById[String(topic.unit_id)];
        const subject = unit ? subjById[String(unit.subject_id)] : undefined;
        if (unit && subject) {
          weakTopics.push({ topic, unit, subject });
        }
      }
    }
  }

  const selectedProgress = selectedTopic
    ? progressMap[String(selectedTopic.topic.id)]
    : undefined;
  const isSelectedCompleted = Boolean(selectedProgress?.completed);
  const answeredInDrawer = Object.keys(answers).length;

  return (
    <main className="min-h-screen bg-[#090611] text-zinc-100 p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-purple-200">
              skillbuild · R23 Catalog
            </h1>
            <p className="text-sm text-zinc-400">
              Click any topic to open study notes, practice quiz &amp; AI tutor
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                onClick={() => router.push("/admin")}
                className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-500/20"
              >
                Admin
              </button>
            )}
            <button
              onClick={() => router.push("/mock-test")}
              className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-1.5 text-xs text-emerald-200 hover:bg-emerald-500/20"
            >
              Mock Tests
            </button>
            <button
              onClick={() => router.push("/pdfs")}
              className="rounded-lg border border-purple-500/30 px-3 py-1.5 text-xs text-purple-200 hover:bg-purple-500/10"
            >
              My PDFs
            </button>
            <button
              onClick={() => router.push("/settings")}
              className="rounded-lg border border-purple-500/30 px-3 py-1.5 text-xs text-purple-200 hover:bg-purple-500/10"
            >
              Settings
            </button>
            <button
              onClick={() => router.push("/")}
              className="rounded-lg border border-purple-500/30 px-3 py-1.5 text-xs text-zinc-300 hover:bg-purple-500/10"
            >
              Profile
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200 break-words">
            {error}
          </div>
        )}

        {!data && !error && (
          <p className="text-sm text-zinc-400">Loading catalog...</p>
        )}

        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-xl border border-purple-500/30 bg-[#120c22] p-4">
                <p className="text-xs text-zinc-400">Subjects</p>
                <p className="text-2xl font-semibold text-purple-200">
                  {data.subjects.length}
                </p>
              </div>
              <div className="rounded-xl border border-purple-500/30 bg-[#120c22] p-4">
                <p className="text-xs text-zinc-400">Units</p>
                <p className="text-2xl font-semibold text-purple-200">
                  {data.units.length}
                </p>
              </div>
              <div className="rounded-xl border border-purple-500/30 bg-[#120c22] p-4">
                <p className="text-xs text-zinc-400">Topics</p>
                <p className="text-2xl font-semibold text-purple-200">
                  {data.topics.length}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-[#0c1d18] p-4">
                <p className="text-xs text-emerald-300/80">Completed</p>
                <p className="text-2xl font-semibold text-emerald-200">
                  {completedCount}/{data.topics.length}
                </p>
              </div>
            </div>

            {weakTopics.length > 0 && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-950/20 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-amber-200">
                      Needs Revision ({weakTopics.length}{" "}
                      {weakTopics.length === 1 ? "topic" : "topics"} below 70% quiz accuracy)
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Revisit notes, ask the AI Tutor, and retake the quiz to clear these flags.
                    </p>
                  </div>
                  <button
                    onClick={() => router.push("/mock-test")}
                    className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20"
                  >
                    Practice Mock Test →
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {weakTopics.map((item) => {
                    const p = progressMap[String(item.topic.id)];
                    return (
                      <button
                        key={item.topic.id}
                        onClick={() => openTopic(item)}
                        className="rounded-lg border border-amber-500/30 bg-[#120c22] px-3 py-1.5 text-xs text-amber-100 hover:border-amber-400 transition"
                      >
                        {item.topic.title ?? item.topic.name}{" "}
                        <span className="text-amber-300 font-mono ml-1">
                          ({p?.quiz_score ?? 0}/{p?.quiz_total ?? 0})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-3">
              {data.subjects.map((subj, idx) => {
                const sid = String(subj.id ?? subj.code ?? idx);
                const isSelected = sid === selectedSubjectId;
                const sp = getSubjectProgress(subj);
                const pct = sp.total > 0 ? Math.round((sp.done / sp.total) * 100) : 0;
                return (
                  <button
                    key={sid}
                    onClick={() => setSelectedSubjectId(sid)}
                    className={`text-left rounded-xl border p-4 space-y-2.5 transition ${
                      isSelected
                        ? "border-purple-400 bg-purple-950/40"
                        : "border-purple-500/20 bg-[#120c22] hover:border-purple-500/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-zinc-100">
                          {subj.name ?? subj.title ?? subj.code}
                        </p>
                        {subj.code && (
                          <p className="text-xs text-purple-300 mt-0.5">{subj.code}</p>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-emerald-300">
                        {sp.done}/{sp.total} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#090611] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 to-emerald-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {activeSubject && (
              <div className="rounded-2xl border border-purple-500/30 bg-[#120c22] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-medium text-purple-200">
                    {activeSubject.name ?? activeSubject.title} · Units
                  </h2>
                  <button
                    onClick={() => router.push("/mock-test")}
                    className="rounded-lg border border-purple-500/30 px-3 py-1 text-xs text-purple-200 hover:bg-purple-500/10"
                  >
                    Take Subject Mock Test →
                  </button>
                </div>

                {activeUnits.length === 0 ? (
                  <p className="text-sm text-zinc-400">
                    No matching units found for this subject yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activeUnits.map((unit, uIdx) => {
                      const topics = getTopicsForUnit(unit);
                      return (
                        <div
                          key={unit.id ?? uIdx}
                          className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-4 space-y-2.5"
                        >
                          <p className="font-medium text-zinc-100 text-sm">
                            {unit.unit_number ? `Unit ${unit.unit_number}: ` : ""}
                            {unit.title ?? unit.name ?? JSON.stringify(unit)}
                          </p>
                          {topics.length > 0 && (
                            <ul className="space-y-1.5">
                              {topics.map((topic, tIdx) => {
                                const prog = progressMap[String(topic.id)];
                                const done = Boolean(prog?.completed);
                                const weak = isWeakTopic(prog);
                                return (
                                  <li key={topic.id ?? tIdx}>
                                    <button
                                      onClick={() =>
                                        openTopic({
                                          topic,
                                          unit,
                                          subject: activeSubject,
                                        })
                                      }
                                      className="w-full flex items-center justify-between rounded-lg border border-purple-500/15 bg-[#120c22] px-3 py-2 text-left text-xs text-zinc-200 hover:border-purple-400/50 hover:bg-purple-950/30 transition"
                                    >
                                      <span className="pr-3">
                                        {topic.title ?? topic.name ?? JSON.stringify(topic)}
                                      </span>
                                      <span className="flex items-center gap-2 shrink-0">
                                        {weak && (
                                          <span className="rounded-full border border-amber-500/45 bg-amber-950/50 px-2 py-0.5 text-[10px] text-amber-300">
                                            Needs Revision
                                          </span>
                                        )}
                                        {prog?.quiz_total ? (
                                          <span className="rounded-full border border-purple-500/30 bg-purple-950/40 px-2 py-0.5 text-[10px] text-purple-200">
                                            {prog.quiz_score ?? 0}/{prog.quiz_total}
                                          </span>
                                        ) : null}
                                        {done && (
                                          <span className="rounded-full border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 text-[10px] text-emerald-300">
                                            Done ✓
                                          </span>
                                        )}
                                        <span className="text-purple-300">
                                          Study →
                                        </span>
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {selectedTopic && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-xl h-full bg-[#120c22] border-l border-purple-500/30 p-5 md:p-6 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-purple-300">
                    {selectedTopic.subject.name ?? selectedTopic.subject.title}
                    {selectedTopic.subject.code ? ` (${selectedTopic.subject.code})` : ""}
                  </p>
                  <h3 className="text-lg font-semibold text-zinc-100 mt-1">
                    {selectedTopic.topic.title ?? selectedTopic.topic.name}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    {selectedTopic.unit.unit_number
                      ? `Unit ${selectedTopic.unit.unit_number}: `
                      : ""}
                    {selectedTopic.unit.title ?? selectedTopic.unit.name}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedTopic(null)}
                  className="rounded-lg border border-purple-500/30 px-2.5 py-1 text-xs text-zinc-300 hover:bg-purple-500/10"
                >
                  Close
                </button>
              </div>

              <div className="flex flex-wrap gap-2 border-b border-purple-500/20 pb-3">
                <button
                  onClick={() => setActiveTab("notes")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    activeTab === "notes"
                      ? "bg-purple-600 text-white"
                      : "text-zinc-300 hover:bg-purple-500/10"
                  }`}
                >
                  Study Notes
                </button>
                <button
                  onClick={() => setActiveTab("quiz")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    activeTab === "quiz"
                      ? "bg-purple-600 text-white"
                      : "text-zinc-300 hover:bg-purple-500/10"
                  }`}
                >
                  Practice Quiz
                  {content?.quizzes.length ? ` (${content.quizzes.length})` : ""}
                </button>
                <button
                  onClick={() => setActiveTab("tutor")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    activeTab === "tutor"
                      ? "bg-purple-600 text-white"
                      : "text-zinc-300 hover:bg-purple-500/10"
                  }`}
                >
                  Ask AI Tutor
                </button>
                <button
                  onClick={() => setActiveTab("exam")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    activeTab === "exam"
                      ? "bg-purple-600 text-white"
                      : "text-zinc-300 hover:bg-purple-500/10"
                  }`}
                >
                  Exam Grader
                </button>
              </div>

              {(activeTab === "notes" || activeTab === "quiz") && contentLoading && (
                <p className="text-xs text-zinc-400">Loading topic content...</p>
              )}

              {(activeTab === "notes" || activeTab === "quiz") && contentError && (
                <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200 break-words">
                  {contentError}
                </div>
              )}

              {!contentLoading && !contentError && activeTab === "notes" && (
                content?.notes ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-purple-200">
                          Definition
                        </p>
                        {content.notes.exam_priority && (
                          <span className="rounded-full border border-purple-400/30 bg-purple-950/50 px-2 py-0.5 text-[10px] text-purple-200">
                            {content.notes.exam_priority} Priority
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {content.notes.definition}
                      </p>
                    </div>

                    {Array.isArray(content.notes.key_points) &&
                      content.notes.key_points.length > 0 && (
                        <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-4 space-y-2">
                          <p className="text-xs font-medium text-purple-200">
                            Key Points
                          </p>
                          <ul className="space-y-1.5 list-disc pl-4 text-xs text-zinc-300">
                            {content.notes.key_points.map((pt, i) => (
                              <li key={i}>{pt}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {content.notes.worked_example && (
                      <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-4 space-y-2">
                        <p className="text-xs font-medium text-purple-200">
                          Worked Example
                        </p>
                        <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                          {content.notes.worked_example}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-4 text-xs text-zinc-400">
                    No approved study notes available for this topic yet.
                  </div>
                )
              )}

              {!contentLoading && !contentError && activeTab === "quiz" && (
                content?.quizzes && content.quizzes.length > 0 ? (
                  <div className="space-y-4">
                    {content.quizzes.map((q, qIdx) => {
                      const chosen = answers[q.id];
                      const isAnswered = chosen !== undefined;
                      const isCorrect = chosen === q.correct_index;

                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-4 space-y-3"
                        >
                          <p className="text-xs font-medium text-zinc-100 leading-relaxed">
                            {qIdx + 1}. {q.question}
                          </p>
                          <div className="space-y-1.5">
                            {q.options.map((opt, optIdx) => {
                              let style =
                                "border-purple-500/20 bg-[#120c22] text-zinc-300 hover:border-purple-400/50";
                              if (isAnswered) {
                                if (optIdx === q.correct_index) {
                                  style =
                                    "border-emerald-500/60 bg-emerald-950/40 text-emerald-200";
                                } else if (optIdx === chosen) {
                                  style =
                                    "border-red-500/60 bg-red-950/40 text-red-200";
                                }
                              }
                              return (
                                <button
                                  key={optIdx}
                                  disabled={isAnswered}
                                  onClick={() =>
                                    setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                  }
                                  className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition ${style}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {isAnswered && (
                            <p
                              className={`text-[11px] leading-relaxed ${
                                isCorrect ? "text-emerald-300" : "text-red-300"
                              }`}
                            >
                              {isCorrect ? "Correct! " : "Not quite. "}
                              {q.explanation ?? ""}
                            </p>
                          )}
                        </div>
                      );
                    })}

                    {answeredInDrawer > 0 && (
                      <button
                        disabled={savingProgress}
                        onClick={() =>
                          saveTopicProgress(
                            String(selectedTopic.topic.id),
                            isSelectedCompleted,
                            "Quiz score saved."
                          )
                        }
                        className="w-full rounded-lg border border-purple-400/40 bg-purple-950/40 hover:bg-purple-900/40 px-4 py-2 text-xs font-medium text-purple-100 transition disabled:opacity-50"
                      >
                        {savingProgress ? "Saving Score..." : "Save Quiz Score"}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-purple-500/20 bg-[#0d0819] p-4 text-xs text-zinc-400">
                    No approved quiz questions available for this topic yet.
                  </div>
                )
              )}

              {activeTab === "tutor" && (
                <TutorTab
                  topicId={String(selectedTopic.topic.id)}
                  topicName={String(selectedTopic.topic.title ?? selectedTopic.topic.name)}
                />
              )}

              {activeTab === "exam" && (
                <ExamGraderTab
                  topicId={String(selectedTopic.topic.id)}
                  topicName={String(selectedTopic.topic.title ?? selectedTopic.topic.name)}
                />
              )}
            </div>

            <div className="pt-4 border-t border-purple-500/20 mt-5 space-y-2">
              <button
                disabled={savingProgress}
                onClick={() =>
                  saveTopicProgress(
                    String(selectedTopic.topic.id),
                    !isSelectedCompleted
                  )
                }
                className={`w-full rounded-lg px-4 py-2.5 text-sm font-medium transition disabled:opacity-50 ${
                  isSelectedCompleted
                    ? "border border-emerald-500/50 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/50"
                    : "bg-purple-600 hover:bg-purple-500 text-white"
                }`}
              >
                {savingProgress
                  ? "Saving..."
                  : isSelectedCompleted
                    ? "Completed ✓ (Click to Undo)"
                    : "Mark as Completed"}
              </button>
              {progressMessage && (
                <p className="text-xs text-center text-emerald-300">
                  {progressMessage}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
