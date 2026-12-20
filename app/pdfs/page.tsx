"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, supabase } from "@/lib/api";

type StudentDoc = {
  id: string;
  filename: string;
  file_size_bytes: number;
  page_count: number;
  chunk_count: number;
  created_at: string;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function MyPdfsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<StudentDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  async function loadDocs() {
    setLoading(true);
    setError("");
    try {
      const res = await api("/documents");
      if (!res.ok) {
        setError(`Failed to load PDFs (${res.status}): ${await res.text()}`);
        return;
      }
      const data = await res.json();
      setDocs(data.documents ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load PDFs");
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
      await loadDocs();
    }
    init();
  }, [router]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setStatusMsg("");

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a .pdf file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("PDF exceeds the 5 MB limit.");
      return;
    }

    setUploading(true);
    setStatusMsg(`Extracting pages and indexing "${file.name}" with bge-m3...`);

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
        setDocs((prev) => [data.document, ...prev]);
        setStatusMsg(
          `Indexed "${data.document.filename}" (${data.document.page_count} pages, ${data.document.chunk_count} searchable chunks).`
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

  async function handleDelete(doc: StudentDoc) {
    setDeletingId(doc.id);
    setError("");
    setStatusMsg("");
    try {
      const res = await api(`/documents/${doc.id}`, { method: "DELETE" });
      if (!res.ok) {
        setError(`Delete failed (${res.status}): ${await res.text()}`);
        return;
      }
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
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
              My Study PDFs (Private RAG)
            </h1>
            <p className="text-sm text-zinc-400">
              Upload R23 lecture slides or lab manuals for page-cited AI Tutor answers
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
            <div>
              <h2 className="text-sm font-semibold text-purple-200">
                Upload a Text-Based PDF ({docs.length}/5 used)
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Max 5 MB · Max 40 pages · Private to your account only (never shared in public cache)
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                disabled={uploading || docs.length >= 5}
                onChange={handleFileChange}
                className="hidden"
                id="pdf-upload-input"
              />
              <label
                htmlFor="pdf-upload-input"
                className={`inline-block rounded-lg px-4 py-2 text-xs font-medium text-white transition ${
                  uploading || docs.length >= 5
                    ? "bg-purple-600/40 cursor-not-allowed"
                    : "bg-purple-600 hover:bg-purple-500 cursor-pointer"
                }`}
              >
                {uploading ? "Indexing PDF..." : "Choose & Index PDF"}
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

        {/* Indexed PDF List */}
        <section className="rounded-2xl border border-purple-500/25 bg-[#120c22] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-purple-200">
            Indexed Documents
          </h2>

          {loading ? (
            <p className="text-xs text-zinc-400">Loading your PDFs...</p>
          ) : docs.length === 0 ? (
            <p className="text-xs text-zinc-400">
              No PDFs uploaded yet. Upload your first R23 lecture PDF above, then turn on{" "}
              <span className="text-purple-300">Use My PDFs</span> inside any topic&apos;s Ask AI Tutor tab.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {docs.map((doc) => (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-500/20 bg-[#0d0819] p-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-100 truncate">
                      {doc.filename}
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {doc.page_count} pages · {doc.chunk_count} indexed chunks ·{" "}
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
