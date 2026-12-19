"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  api,
  getUserGeminiKey,
  setUserGeminiKey,
  supabase,
} from "@/lib/api";

type ProfileInfo = {
  regulation?: string;
  semester?: number;
  role?: string;
  consent_version?: string;
};

export default function SettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileInfo | null>(null);
  const [geminiKey, setGeminiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");

  useEffect(() => {
    setGeminiKey(getUserGeminiKey());
    async function load() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.push("/");
        return;
      }
      const res = await api("/me/profile");
      if (res.ok) {
        const json = await res.json();
        setProfile(json.profile ?? null);
      }
    }
    load();
  }, [router]);

  function handleSaveKey() {
    setUserGeminiKey(geminiKey);
    setKeyStatus(
      geminiKey.trim()
        ? "Saved locally in this browser. Your AI Tutor requests will use your personal Gemini key first."
        : "Removed personal key. Using skillbuild's shared free pool."
    );
  }

  function handleClearKey() {
    setGeminiKey("");
    setUserGeminiKey("");
    setKeyStatus("Removed personal key from this browser.");
  }

  async function handleExport() {
    setBusy("export");
    setMessage("");
    try {
      const res = await api("/me/export");
      if (!res.ok) {
        setMessage(`Export failed (${res.status}): ${await res.text()}`);
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `skillbuild-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage("Downloaded your JSON data export.");
    } finally {
      setBusy("");
    }
  }

  async function handleSignOut() {
    setBusy("signout");
    await supabase.auth.signOut();
    router.push("/");
  }

  async function handleDeleteAccount() {
    if (confirmDelete.trim().toUpperCase() !== "DELETE") {
      setMessage('Type "DELETE" in the confirmation box first.');
      return;
    }
    setBusy("delete");
    setMessage("");
    try {
      const res = await api("/me/account", { method: "DELETE" });
      if (!res.ok) {
        setMessage(`Delete failed (${res.status}): ${await res.text()}`);
        return;
      }
      setUserGeminiKey("");
      await supabase.auth.signOut();
      router.push("/");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="min-h-screen bg-[#090611] text-zinc-100 p-6 md:p-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-purple-200">Settings</h1>
            <p className="text-sm text-zinc-400">
              Account, optional personal API key &amp; privacy controls
            </p>
          </div>
          <button
            onClick={() => router.push("/dashboard")}
            className="rounded-lg border border-purple-500/30 px-3.5 py-1.5 text-xs text-purple-200 hover:bg-purple-500/10"
          >
            ← Dashboard
          </button>
        </header>

        <section className="rounded-2xl border border-purple-500/25 bg-[#120c22] p-5 space-y-2">
          <h2 className="text-sm font-semibold text-purple-200">Study Profile</h2>
          <p className="text-xs text-zinc-300">
            Regulation: <span className="text-zinc-100">{profile?.regulation ?? "R23"}</span> ·
            Semester: <span className="text-zinc-100">{profile?.semester ?? 4}</span> ·
            Role: <span className="text-purple-300">{profile?.role ?? "student"}</span>
          </p>
        </section>

        <section className="rounded-2xl border border-purple-500/25 bg-[#120c22] p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-purple-200">
              Optional Personal Gemini API Key
            </h2>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Leave this empty to study on skillbuild&apos;s free shared pool. If shared
              free providers are busy during exam week, paste your own free key from{" "}
              <a
                href="https://aistudio.google.com/api-keys"
                target="_blank"
                rel="noreferrer"
                className="underline text-purple-300"
              >
                Google AI Studio
              </a>
              . It is saved <strong>only in your browser</strong> and never stored in our database.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type={showKey ? "text" : "password"}
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIza... (optional)"
              className="flex-1 rounded-lg border border-purple-500/30 bg-[#090611] px-3 py-2 text-xs text-zinc-100"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              className="rounded-lg border border-purple-500/30 px-3 py-2 text-xs text-zinc-300 hover:bg-purple-500/10"
            >
              {showKey ? "Hide" : "Show"}
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSaveKey}
              className="rounded-lg bg-purple-600 hover:bg-purple-500 px-3.5 py-1.5 text-xs font-medium text-white"
            >
              Save Locally
            </button>
            {geminiKey && (
              <button
                type="button"
                onClick={handleClearKey}
                className="rounded-lg border border-purple-500/30 px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-purple-500/10"
              >
                Remove Key
              </button>
            )}
          </div>
          {keyStatus && <p className="text-xs text-emerald-300">{keyStatus}</p>}
        </section>

        <section className="rounded-2xl border border-purple-500/25 bg-[#120c22] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-purple-200">Your Data &amp; Session</h2>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy === "export"}
              onClick={handleExport}
              className="rounded-lg border border-purple-500/40 px-4 py-2 text-xs font-medium text-purple-200 hover:bg-purple-500/10 disabled:opacity-50"
            >
              {busy === "export" ? "Exporting..." : "Export My Data (JSON)"}
            </button>
            <button
              disabled={busy === "signout"}
              onClick={handleSignOut}
              className="rounded-lg border border-zinc-600 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
            >
              Sign Out
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-red-500/30 bg-red-950/20 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-red-300">Delete Account</h2>
          <p className="text-xs text-zinc-400">
            Permanently deletes your profile, progress, AI tutor history, and login account.
            Type <span className="font-mono text-red-300">DELETE</span> to confirm.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={confirmDelete}
              onChange={(e) => setConfirmDelete(e.target.value)}
              placeholder='Type "DELETE"'
              className="rounded-lg border border-red-500/30 bg-[#090611] px-3 py-2 text-xs text-zinc-100"
            />
            <button
              disabled={busy === "delete"}
              onClick={handleDeleteAccount}
              className="rounded-lg bg-red-600 hover:bg-red-500 px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              {busy === "delete" ? "Deleting..." : "Permanently Delete"}
            </button>
          </div>
        </section>

        {message && <p className="text-xs text-purple-300">{message}</p>}
      </div>
    </main>
  );
}
