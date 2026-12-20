"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, supabase } from "@/lib/api";

type StudentFile = {
  id: string;
  filename: string;
  file_type?: string;
  unit_label?: string;
  file_size_bytes: number;
  page_count: number;
  chunk_count: number;
  created_at: string;
};

const MAX_FILES = 10;
const ACCEPTED_TYPES =
  ".pdf,.pptx,.docx,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.txt,.md,.py,.sql,.json,.js,.ts,.tsx,.jsx,.html,.css,.c,.cpp,.java,.xml,.yaml,.yml";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUnits(doc: StudentFile): string {
  const label = (doc.unit_label || "p.").toLowerCase();
  const n = doc.page_count || 1;
  if (label === "image") return "Image (Vision OCR)";
  if (label === "slide") return `${n} ${n === 1 ? "slide" : "slides"}`;
  if (label === "sheet") return `${n} ${n === 1 ? "sheet" : "sheets"}`;
  if (label === "section") return `${n} ${n === 1 ? "section" : "sections"}`;
  if (label === "part") return `${n} ${n === 1 ? "part" : "parts"}`;
  return `${n} ${n === 1 ? "page" : "pages"}`;
}

function typeBadgeClass(fileType?: string): string {
  const ft = (fileType || "pdf").toLowerCase();
  if (ft === "pdf") return "border-red-500/40 bg-red-950/40 text-red-200";
  if (ft === "pptx") return "border-amber-500/40 bg-amber-950/40 text-amber-200";
  if (ft === "docx") return "border-sky-500/40 bg-sky-950/40 text-sky-200";
  if (ft === "xlsx" || ft === "csv")
    return "border-emerald-500/40 bg-emerald-950/40 text-emerald-200";
  if (ft === "image")
    return "border-fuchsia-500/40 bg-fuchsia-950/40 text-fuchsia-200";
  return "border-purple-500/40 bg-purple-950/40 text-purple-200";
}

export default function MyFilesPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [files, setFiles] = useState<StudentFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  async function loadFiles() {
    setLoading(true);
    setError("");
    try {
      const res = await api("/documents");
      if (!res.ok) {
        setError(`Failed to load files (${res.status}): ${await res.text()}`);
        return;
      }
      const data = await res.json();
      setFiles(data.documents ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load files");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    async function init() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.push("/");
        return;
      }
      await loadFiles();
    }
    init();
  }, [router]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setStatusMsg("");

    if (file.size > 5 * 1024 * 1024) {
      setError("File exceeds the 5 MB limit.");
      return;
    }

    const isImage = /\.(png|jpe?g|webp)$/i.test(file.name);
    setUploading(true);
    setStatusMsg(
      isImage
        ? `Reading image "${file.name}" with Gemini Vision and indexing...`
        : `Extracting content and indexing "${file.name}" with bge-m3...`
    );

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await api("/documents/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        let detail = `Upload failed (${res.status})`;
        try {
          const body = await res.json();
          if (body?.detail) detail = String(body.detail);
        } catch {
          detail = await res.text();
        }
        setError(detail);
        setStatusMsg("");
        return;
      }

      const data = await res.json();
      if (data.document) {
        const doc: StudentFile = data.document;
        setFiles((prev) => [doc, ...prev]);
        setStatusMsg(
          `Indexed "${doc.filename}" (${formatUnits(doc)}, ${doc.chunk_count} searchable chunks).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setStatusMsg("");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDelete(doc: StudentFile) {
    setDeletingId(doc.id);
    setError("");
    setStatusMsg("");
    try {
      const res = await api(`/documents/${doc.id}`, { method: "DELETE" });
      if (!res.ok) {
        setError(`Delete failed (${res.status}): ${await res.text()}`);
        return;
      }
      setFiles((prev) => prev.filter((d) => d.id !== doc.id));
      setStatusMsg(`Deleted "${doc.filename}" and all indexed chunks.`);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#090611] text-zinc-100 p-6 md:p-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-purple-200">
              My Study Files (Private RAG)
            </h1>
            <p className="text-sm text-zinc-400">
              Upload PDFs, PowerPoint slides, Word docs, Excel/CSV sheets, images, or code notes for cited AI Tutor answers
            </p>
          </div>
          <button
            onClick={() => router.push("/dashboard")}
            className="rounded-lg border border-purple-500/30 px-3.5 py-1.5 text-xs text-purple-200 hover:bg-purple-500/10"
          >
            ← Dashboard
          </button>
        </header>

        {/* Upload Card */}
        <section className="rounded-2xl border border-purple-500/25 bg-[#120c22] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-purple-200">
                Upload Study File ({files.length}/{MAX_FILES} used)
              </h2>
              <p className="text-xs text-zinc-400">
                Max 5 MB · Supports PDF, PPTX, DOCX, XLSX, CSV, PNG/JPG/WEBP images &amp; TXT/MD/code files
              </p>
              <p className="text-[11px] text-zinc-500">
                Private to your account only (never shared in public semantic cache)
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_TYPES}
                disabled={uploading || files.length >= MAX_FILES}
                onChange={handleFileChange}
                className="hidden"
                id="study-file-upload-input"
              />
              <label
                htmlFor="study-file-upload-input"
                className={`inline-block rounded-lg px-4 py-2 text-xs font-medium text-white transition ${
                  uploading || files.length >= MAX_FILES
                    ? "bg-purple-600/40 cursor-not-allowed"
                    : "bg-purple-600 hover:bg-purple-500 cursor-pointer"
                }`}
              >
                {uploading ? "Indexing File..." : "Choose & Index File"}
              </label>
            </div>
          </div>

          {statusMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">
              {error}
            </div>
          )}
        </section>

        {/* Indexed File List */}
        <section className="rounded-2xl border border-purple-500/25 bg-[#120c22] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-purple-200">
            Indexed Files
          </h2>

          {loading ? (
            <p className="text-xs text-zinc-400">Loading your files...</p>
          ) : files.length === 0 ? (
            <p className="text-xs text-zinc-400">
              No files uploaded yet. Upload slides, notes, spreadsheets, or whiteboard photos above, then enable{" "}
              <span className="text-purple-300">Use My Files</span> inside any topic&apos;s Ask AI Tutor tab.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {files.map((doc) => (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-500/20 bg-[#0d0819] p-3.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] uppercase shrink-0 ${typeBadgeClass(
                          doc.file_type
                        )}`}
                      >
                        {doc.file_type || "pdf"}
                      </span>
                      <p className="text-xs font-medium text-zinc-100 truncate">
                        {doc.filename}
                      </p>
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      {formatUnits(doc)} · {doc.chunk_count} indexed chunks ·{" "}
                      {formatBytes(doc.file_size_bytes)}
                    </p>
                  </div>
                  <button
                    disabled={deletingId === doc.id}
                    onClick={() => handleDelete(doc)}
                    className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs text-red-300 hover:bg-red-950/40 disabled:opacity-50"
                  >
                    {deletingId === doc.id ? "Deleting..." : "Delete"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
