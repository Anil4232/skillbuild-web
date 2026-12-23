"use client";

import AppShell from "@/components/AppShell";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileText,
  Flag,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Sliders,
  Trash2,
  Users,
} from "lucide-react";
import { api, supabase } from "@/lib/api";

type ProviderRow = {
  provider: string;
  model: string;
  calls: number;
  ok: number;
  rate_limited: number;
  errors: number;
  error_rate_pct: number;
  fallback_rate_pct: number;
  avg_latency_ms: number;
};

type ProviderWindow = {
  total_calls: number;
  total_errors: number;
  total_fallbacks: number;
  error_rate_pct: number;
  fallback_rate_pct: number;
  providers: ProviderRow[];
};

type SystemSettings = {
  tutor_mode: "normal" | "byok_only" | "paused";
  uploads_enabled: boolean;
  site_notice: string;
  updated_at?: string | null;
};

type AdminStats = {
  accounts: {
    total_auth: number;
    onboarded: number;
    active_7d: number;
  };
  activity_7d: {
    tutor_questions: number;
    mock_tests: number;
    graded_exams: number;
    comm_sessions?: number;
  };
  rag: {
    total_documents: number;
    total_chunks: number;
    total_size_mb: number;
    failed_parses: number;
  };
  reports: {
    open_count: number;
  };
  content: {
    total_topics: number;
    pending_drafts: number;
  };
  provider_health: {
    last_24h: ProviderWindow;
    last_7d: ProviderWindow;
  };
  settings: SystemSettings;
};

type AiReviewLog = {
  id: string;
  topic_id: string;
  topic_name: string;
  subject_code: string;
  action: "approved" | "edited_and_approved" | "escalated" | "rolled_back";
  reviewer_model: string;
  change_summary: string;
  issues: string[];
  rolled_back: boolean;
  created_at?: string;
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

function formatTime(iso?: string | null): string {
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

function renderInlineMarkdown(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#3b0764]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-purple-100/80 px-1.5 py-0.5 font-mono text-xs text-[#5b21b6]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={idx} className="italic text-purple-900">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={idx}>{tok}</Fragment>;
  });
}

function FormattedMarkdown({ content }: { content: string }) {
  const segments = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2 text-sm leading-relaxed text-zinc-800">
      {segments.map((seg, sIdx) => {
        if (seg.startsWith("```") && seg.endsWith("```")) {
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, "");
          return (
            <pre
              key={sIdx}
              className="overflow-x-auto rounded-xl border border-purple-100 bg-purple-950/[0.04] p-3 font-mono text-xs text-zinc-800"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }

        const lines = seg.split("\n");
        const nodes: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const trimmed = lines[i].trim();
          if (!trimmed) {
            i += 1;
            continue;
          }

          // Markdown table block
          if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
            const tableLines: string[] = [];
            while (i < lines.length && lines[i].trim().startsWith("|")) {
              tableLines.push(lines[i].trim());
              i += 1;
            }
            const parsedRows = tableLines
              .filter((row) => !/^\|[\s:-]+\|$/.test(row.replace(/\|/g, "|").replace(/[^|:\-\s]/g, "x")))
              .map((row) =>
                row
                  .slice(1, -1)
                  .split("|")
                  .map((c) => c.trim())
              );

            if (parsedRows.length > 0) {
              const [header, ...body] = parsedRows;
              nodes.push(
                <div key={`tbl-${i}`} className="overflow-x-auto rounded-xl border border-purple-100">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-purple-50/80 text-[#5b21b6]">
                      <tr>
                        {header.map((cell, cIdx) => (
                          <th key={cIdx} className="border-b border-purple-100 px-3 py-2 font-semibold">
                            {renderInlineMarkdown(cell)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {body.map((r, rIdx) => (
                        <tr key={rIdx} className="border-b border-purple-50 last:border-b-0">
                          {r.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-2 text-zinc-700">
                              {renderInlineMarkdown(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
              continue;
            }
          }

          // Headings
          if (/^#{1,4}\s+/.test(trimmed)) {
            nodes.push(
              <p key={`h-${i}`} className="pt-1 text-sm font-bold text-[#5b21b6]">
                {renderInlineMarkdown(trimmed.replace(/^#{1,4}\s+/, ""))}
              </p>
            );
            i += 1;
            continue;
          }

          // Bullet points
          if (/^[-*\u2022]\s+/.test(trimmed)) {
            const listItems: string[] = [];
            while (i < lines.length && /^[-*\u2022]\s+/.test(lines[i].trim())) {
              listItems.push(lines[i].trim().replace(/^[-*\u2022]\s+/, ""));
              i += 1;
            }
            nodes.push(
              <ul key={`ul-${i}`} className="list-disc space-y-1 pl-5 text-zinc-700">
                {listItems.map((item, idx) => (
                  <li key={idx}>{renderInlineMarkdown(item)}</li>
                ))}
              </ul>
            );
            continue;
          }

          // Numbered list
          if (/^\d+\.\s+/.test(trimmed)) {
            const listItems: string[] = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
              listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
              i += 1;
            }
            nodes.push(
              <ol key={`ol-${i}`} className="list-decimal space-y-1 pl-5 text-zinc-700">
                {listItems.map((item, idx) => (
                  <li key={idx}>{renderInlineMarkdown(item)}</li>
                ))}
              </ol>
            );
            continue;
          }

          nodes.push(
            <p key={`p-${i}`} className="text-zinc-700">
              {renderInlineMarkdown(trimmed)}
            </p>
          );
          i += 1;
        }

        return (
          <div key={sIdx} className="space-y-1.5">
            {nodes}
          </div>
        );
      })}
    </div>
  );
}

export default function AdminPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<TutorReport[]>([]);
  const [reviewLogs, setReviewLogs] = useState<AiReviewLog[]>([]);

  const [healthWindow, setHealthWindow] = useState<"last_24h" | "last_7d">("last_24h");
  const [logFilter, setLogFilter] = useState<"all" | "escalated">("all");
  const [expandedReports, setExpandedReports] = useState<Record<string, boolean>>({});

  // Live system controls draft
  const [tutorMode, setTutorMode] = useState<"normal" | "byok_only" | "paused">("normal");
  const [uploadsEnabled, setUploadsEnabled] = useState(true);
  const [siteNotice, setSiteNotice] = useState("");

  const [busyKey, setBusyKey] = useState("");

  const loadAll = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError("");

    try {
      const statsRes = await api("/admin/stats");
      if (statsRes.status === 403) {
        setForbidden(true);
        return;
      }
      if (!statsRes.ok) {
        setError(`Failed to load admin console (${statsRes.status}): ${await statsRes.text()}`);
        return;
      }

      const statsJson: AdminStats = await statsRes.json();
      setStats(statsJson);
      setTutorMode(statsJson.settings?.tutor_mode ?? "normal");
      setUploadsEnabled(Boolean(statsJson.settings?.uploads_enabled ?? true));
      setSiteNotice(statsJson.settings?.site_notice ?? "");

      const [repRes, logRes] = await Promise.all([
        api("/admin/reports"),
        api("/admin/ai-manager/logs?limit=30"),
      ]);

      if (repRes.ok) {
        const repJson = await repRes.json();
        setReports(repJson.reports ?? []);
      }
      if (logRes.ok) {
        const logJson = await logRes.json();
        setReviewLogs(logJson.logs ?? []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load admin console");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.push("/");
        return;
      }
      await loadAll(false);
    }
    init();
  }, [router, loadAll]);

  async function handleSaveControls() {
    setBusyKey("save-controls");
    setError("");
    setNotice("");
    try {
      const res = await api("/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          tutor_mode: tutorMode,
          uploads_enabled: uploadsEnabled,
          site_notice: siteNotice.trim(),
        }),
      });
      if (!res.ok) {
        throw new Error(`Could not save controls (${res.status}): ${await res.text()}`);
      }
      setNotice("System controls updated live.");
      await loadAll(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save controls");
    } finally {
      setBusyKey("");
    }
  }

  async function handleRunAiManager() {
    setBusyKey("run-ai-manager");
    setError("");
    setNotice("");
    try {
      const res = await api("/admin/ai-manager/run", {
        method: "POST",
        body: JSON.stringify({ max_topics: 5 }),
      });
      if (!res.ok) {
        throw new Error(`AI Manager run failed (${res.status}): ${await res.text()}`);
      }
      const data = await res.json();
      if (data.reviewed === 0) {
        setNotice("AI Manager check complete \u2014 no pending drafts found.");
      } else {
        setNotice(
          `AI Manager reviewed ${data.reviewed} topic(s): ${data.approved} approved, ${data.edited_and_approved} edited & approved, ${data.escalated} escalated.`
        );
      }
      await loadAll(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI Manager run failed");
    } finally {
      setBusyKey("");
    }
  }

  async function handleRollback(logId: string) {
    setBusyKey(`rollback-${logId}`);
    setError("");
    setNotice("");
    try {
      const res = await api(`/admin/ai-manager/rollback/${logId}`, { method: "POST" });
      if (!res.ok) {
        throw new Error(`Rollback failed (${res.status}): ${await res.text()}`);
      }
      setNotice("AI Manager edit rolled back to the previous snapshot.");
      await loadAll(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Rollback failed");
    } finally {
      setBusyKey("");
    }
  }

  async function handleResolveReport(reportId: string) {
    setBusyKey(`report-${reportId}`);
    setError("");
    setNotice("");
    try {
      const res = await api(`/admin/reports/${reportId}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error(`Could not resolve report (${res.status}): ${await res.text()}`);
      }
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      setNotice("Tutor report resolved and removed.");
      await loadAll(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to resolve report");
    } finally {
      setBusyKey("");
    }
  }

  const escalatedCount = useMemo(
    () => reviewLogs.filter((l) => l.action === "escalated" && !l.rolled_back).length,
    [reviewLogs]
  );

  const visibleLogs = useMemo(() => {
    if (logFilter === "escalated") {
      return reviewLogs.filter((l) => l.action === "escalated");
    }
    return reviewLogs;
  }, [reviewLogs, logFilter]);

  const activeHealth = stats?.provider_health?.[healthWindow];
  const totalActivity7d =
    (stats?.activity_7d.tutor_questions ?? 0) +
    (stats?.activity_7d.mock_tests ?? 0) +
    (stats?.activity_7d.graded_exams ?? 0) +
    (stats?.activity_7d.comm_sessions ?? 0);

  if (loading) {
    return (
      <AppShell isAdmin={true}>
        <div className="rounded-3xl border border-purple-100 bg-white/90 p-10 text-center shadow-sm">
          <p className="text-sm font-medium text-[#5b21b6]">Loading Admin Console...</p>
        </div>
      </AppShell>
    );
  }

  if (forbidden) {
    return (
      <AppShell isAdmin={true}>
        <div className="mx-auto max-w-lg rounded-3xl border border-purple-100 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#5b21b6]" />
          <h1 className="text-xl font-bold text-[#5b21b6]">Admin Access Required</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Your account does not have admin or reviewer permissions for this console.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell isAdmin={true}>
      <div className="space-y-6">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-[#5b21b6] sm:text-3xl">
            Admin Console
          </h1>
          <button
            type="button"
            onClick={() => loadAll(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-purple-200 bg-white px-4 py-2 text-sm font-semibold text-[#5b21b6] shadow-2xs transition hover:bg-purple-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Status Banners */}
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm font-medium text-[#5b21b6]">
            {notice}
          </div>
        )}

        {/* Top Zero-PII KPI Row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-purple-100 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">
                Total Accounts
              </span>
              <Users className="h-4 w-4 text-[#5b21b6]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#3b0764]">
              {stats?.accounts.total_auth ?? 0}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Onboarded: <span className="font-semibold text-zinc-700">{stats?.accounts.onboarded ?? 0}</span> &middot; Active (7d):{" "}
              <span className="font-semibold text-zinc-700">{stats?.accounts.active_7d ?? 0}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-purple-100 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">
                Study Activity (7d)
              </span>
              <Activity className="h-4 w-4 text-[#5b21b6]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#3b0764]">{totalActivity7d}</p>
            <p className="mt-1 text-xs text-zinc-500">
              Tutor {stats?.activity_7d.tutor_questions ?? 0} &middot; Mocks {stats?.activity_7d.mock_tests ?? 0} &middot; Exams{" "}
              {stats?.activity_7d.graded_exams ?? 0} &middot; Comms {stats?.activity_7d.comm_sessions ?? 0}
            </p>
          </div>

          <div className="rounded-2xl border border-purple-100 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">
                Open Tutor Reports
              </span>
              <Flag className="h-4 w-4 text-[#5b21b6]" />
            </div>
            <p
              className={`mt-2 text-3xl font-bold ${
                (stats?.reports.open_count ?? 0) > 0 ? "text-amber-600" : "text-[#3b0764]"
              }`}
            >
              {stats?.reports.open_count ?? 0}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {(stats?.reports.open_count ?? 0) === 0
                ? "All flagged responses cleared"
                : "Needs review below"}
            </p>
          </div>

          <div className="rounded-2xl border border-purple-100 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">
                RAG & Storage
              </span>
              <FileText className="h-4 w-4 text-[#5b21b6]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#3b0764]">
              {stats?.rag.total_documents ?? 0}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {stats?.rag.total_size_mb ?? 0} MB &middot; {stats?.rag.total_chunks ?? 0} chunks &middot;{" "}
              <span
                className={
                  (stats?.rag.failed_parses ?? 0) > 0 ? "font-semibold text-red-600" : "text-zinc-500"
                }
              >
                {stats?.rag.failed_parses ?? 0} failed
              </span>
            </p>
          </div>
        </div>

        {/* Live System Controls (Kill Switches) */}
        <section className="rounded-2xl border border-purple-100 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-50 pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-[#5b21b6]" />
              <h2 className="text-base font-bold text-[#5b21b6]">System Controls</h2>
            </div>
            <span className="text-xs text-zinc-500">
              Updated: {formatTime(stats?.settings?.updated_at)}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Tutor Mode */}
            <div className="lg:col-span-4">
              <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                AI Tutor Mode
              </label>
              <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-purple-50/70 p-1">
                {(
                  [
                    { id: "normal", label: "Normal" },
                    { id: "byok_only", label: "BYOK Only" },
                    { id: "paused", label: "Paused" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTutorMode(opt.id)}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
                      tutorMode === opt.id
                        ? "bg-[#5b21b6] text-white shadow-2xs"
                        : "text-purple-900 hover:bg-white/70"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Document Uploads */}
            <div className="lg:col-span-3">
              <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                Document Uploads
              </label>
              <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-purple-50/70 p-1">
                <button
                  type="button"
                  onClick={() => setUploadsEnabled(true)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    uploadsEnabled
                      ? "bg-[#5b21b6] text-white shadow-2xs"
                      : "text-purple-900 hover:bg-white/70"
                  }`}
                >
                  Enabled
                </button>
                <button
                  type="button"
                  onClick={() => setUploadsEnabled(false)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    !uploadsEnabled
                      ? "bg-red-600 text-white shadow-2xs"
                      : "text-purple-900 hover:bg-white/70"
                  }`}
                >
                  Paused
                </button>
              </div>
            </div>

            {/* Site Notice */}
            <div className="lg:col-span-5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-600">
                Site Notice Banner (optional)
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={siteNotice}
                  onChange={(e) => setSiteNotice(e.target.value)}
                  maxLength={240}
                  placeholder={"e.g., High exam traffic \u2014 replies may take a few seconds"}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm text-zinc-800 outline-none focus:border-[#5b21b6]"
                />
                <button
                  type="button"
                  onClick={handleSaveControls}
                  disabled={busyKey === "save-controls"}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#5b21b6] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#4c1d95] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {busyKey === "save-controls" ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* AI Manager + AI Provider Health Grid */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Automated AI Manager Audit & Escalation Queue */}
          <section className="rounded-2xl border border-purple-100 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-50 pb-3">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-[#5b21b6]" />
                <h2 className="text-base font-bold text-[#5b21b6]">AI Manager</h2>
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-[#5b21b6]">
                  {stats?.content.pending_drafts ?? 0} pending
                </span>
                {escalatedCount > 0 && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    {escalatedCount} escalated
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-lg bg-purple-50 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setLogFilter("all")}
                    className={`rounded-md px-2.5 py-1 ${
                      logFilter === "all" ? "bg-white text-[#5b21b6] shadow-2xs" : "text-zinc-600"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogFilter("escalated")}
                    className={`rounded-md px-2.5 py-1 ${
                      logFilter === "escalated" ? "bg-white text-[#5b21b6] shadow-2xs" : "text-zinc-600"
                    }`}
                  >
                    Escalated
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleRunAiManager}
                  disabled={busyKey === "run-ai-manager"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#5b21b6] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4c1d95] disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {busyKey === "run-ai-manager" ? "Running..." : "Run Now"}
                </button>
              </div>
            </div>

            <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {visibleLogs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-purple-200 bg-purple-50/40 p-6 text-center text-xs text-zinc-500">
                  {logFilter === "escalated"
                    ? "No escalated topics &mdash; all automated reviews passed cleanly."
                    : "No AI Manager audit entries yet. Click Run Now whenever new draft topics are seeded."}
                </div>
              ) : (
                visibleLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-purple-100 bg-purple-50/25 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {log.action === "escalated" ? (
                          <AlertTriangle className="h-4 w-4 text-amber-600" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        )}
                        <span className="text-sm font-semibold text-[#3b0764]">
                          {log.subject_code ? `${log.subject_code} \u00b7 ` : ""}
                          {log.topic_name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            log.rolled_back
                              ? "bg-zinc-200 text-zinc-700"
                              : log.action === "escalated"
                              ? "bg-amber-100 text-amber-800"
                              : log.action === "edited_and_approved"
                              ? "bg-purple-100 text-[#5b21b6]"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {log.rolled_back ? "rolled back" : log.action.replaceAll("_", " ")}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-zinc-400">{formatTime(log.created_at)}</span>
                        {!log.rolled_back &&
                          (log.action === "approved" || log.action === "edited_and_approved") && (
                            <button
                              type="button"
                              onClick={() => handleRollback(log.id)}
                              disabled={busyKey === `rollback-${log.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#5b21b6] hover:bg-purple-50 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Undo
                            </button>
                          )}
                      </div>
                    </div>

                    <p className="mt-1.5 text-xs text-zinc-600">{log.change_summary}</p>
                    <p className="mt-1 text-[11px] text-zinc-400">Model: {log.reviewer_model}</p>

                    {Array.isArray(log.issues) && log.issues.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-amber-800">
                        {log.issues.map((iss, idx) => (
                          <li key={idx}>{iss}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* AI Provider Health & Fallback Monitor */}
          <section className="rounded-2xl border border-purple-100 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-50 pb-3">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-[#5b21b6]" />
                <h2 className="text-base font-bold text-[#5b21b6]">AI Provider Health</h2>
              </div>

              <div className="flex rounded-lg bg-purple-50 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setHealthWindow("last_24h")}
                  className={`rounded-md px-2.5 py-1 ${
                    healthWindow === "last_24h"
                      ? "bg-white text-[#5b21b6] shadow-2xs"
                      : "text-zinc-600"
                  }`}
                >
                  24h
                </button>
                <button
                  type="button"
                  onClick={() => setHealthWindow("last_7d")}
                  className={`rounded-md px-2.5 py-1 ${
                    healthWindow === "last_7d"
                      ? "bg-white text-[#5b21b6] shadow-2xs"
                      : "text-zinc-600"
                  }`}
                >
                  7d
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg bg-purple-50 px-2.5 py-1 font-semibold text-[#5b21b6]">
                Calls: {activeHealth?.total_calls ?? 0}
              </span>
              <span
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  (activeHealth?.error_rate_pct ?? 0) > 10
                    ? "bg-red-50 text-red-700"
                    : "bg-zinc-100 text-zinc-700"
                }`}
              >
                Error Rate: {activeHealth?.error_rate_pct ?? 0}%
              </span>
              <span
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  (activeHealth?.fallback_rate_pct ?? 0) > 20
                    ? "bg-amber-50 text-amber-800"
                    : "bg-zinc-100 text-zinc-700"
                }`}
              >
                Fallback Rate: {activeHealth?.fallback_rate_pct ?? 0}%
              </span>
            </div>

            <div className="mt-4 max-h-72 overflow-auto">
              {!activeHealth || activeHealth.providers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-purple-200 bg-purple-50/40 p-6 text-center text-xs text-zinc-500">
                  No provider telemetry recorded in this window yet. Metrics populate automatically on the next AI request.
                </div>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-purple-100 text-purple-800">
                      <th className="py-2 pr-3 font-semibold">Provider / Model</th>
                      <th className="px-2 py-2 font-semibold">Calls</th>
                      <th className="px-2 py-2 font-semibold">429</th>
                      <th className="px-2 py-2 font-semibold">Err %</th>
                      <th className="px-2 py-2 font-semibold">Fallback</th>
                      <th className="py-2 pl-2 text-right font-semibold">Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeHealth.providers.map((p) => (
                      <tr
                        key={`${p.provider}-${p.model}`}
                        className="border-b border-purple-50 last:border-b-0"
                      >
                        <td className="py-2.5 pr-3">
                          <span className="font-semibold text-[#3b0764]">{p.provider}</span>
                          <div className="truncate text-[11px] text-zinc-500">{p.model}</div>
                        </td>
                        <td className="px-2 py-2.5 font-medium text-zinc-700">{p.calls}</td>
                        <td
                          className={`px-2 py-2.5 font-semibold ${
                            p.rate_limited > 0 ? "text-amber-700" : "text-zinc-500"
                          }`}
                        >
                          {p.rate_limited}
                        </td>
                        <td
                          className={`px-2 py-2.5 font-semibold ${
                            p.error_rate_pct > 10 ? "text-red-600" : "text-zinc-700"
                          }`}
                        >
                          {p.error_rate_pct}%
                        </td>
                        <td className="px-2 py-2.5 text-zinc-700">{p.fallback_rate_pct}%</td>
                        <td className="py-2.5 pl-2 text-right font-mono text-zinc-600">
                          {(p.avg_latency_ms / 1000).toFixed(2)}s
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>

        {/* Open Tutor Reports (Formatted Markdown ? No Raw Stars) */}
        <section className="rounded-2xl border border-purple-100 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-purple-50 pb-3">
            <div className="flex items-center gap-2">
              <Flag className="h-5 w-5 text-[#5b21b6]" />
              <h2 className="text-base font-bold text-[#5b21b6]">
                Open Tutor Reports ({reports.length})
              </h2>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {reports.length === 0 ? (
              <div className="rounded-xl border border-dashed border-purple-200 bg-purple-50/40 p-8 text-center text-sm text-zinc-500">
                No open tutor reports. Flagged AI answers will appear here for review.
              </div>
            ) : (
              reports.map((rep) => {
                const isExpanded = Boolean(expandedReports[rep.id]);
                return (
                  <div
                    key={rep.id}
                    className="rounded-2xl border border-purple-100 bg-purple-50/20 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-[#5b21b6]">
                            {rep.topic_name}
                          </span>
                          {rep.provider && (
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-zinc-600 ring-1 ring-purple-100">
                              {rep.provider}
                              {rep.model ? ` \u00b7 ${rep.model}` : ""}
                            </span>
                          )}
                          <span className="text-xs text-zinc-400">
                            {formatTime(rep.created_at)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#3b0764]">
                          Reason: <span className="font-normal text-zinc-700">{rep.reason || "No reason provided"}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {rep.message_content && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReports((prev) => ({
                                ...prev,
                                [rep.id]: !prev[rep.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#5b21b6] hover:bg-purple-50"
                          >
                            {isExpanded ? (
                              <>
                                Hide Answer <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Show Answer <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleResolveReport(rep.id)}
                          disabled={busyKey === `report-${rep.id}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {busyKey === `report-${rep.id}` ? "Resolving..." : "Resolve"}
                        </button>
                      </div>
                    </div>

                    {isExpanded && rep.message_content && (
                      <div className="mt-3 max-h-80 overflow-y-auto rounded-xl border border-purple-100 bg-white p-4">
                        <FormattedMarkdown content={rep.message_content} />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
