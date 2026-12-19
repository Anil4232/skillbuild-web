"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, login, supabase } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<string>("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setEmail(data.session?.user?.email ?? null);
    });
  }, []);

  async function saveProfile() {
    setStatus("Saving...");
    try {
      const res = await api("/me/profile", {
        method: "PUT",
        body: JSON.stringify({
          regulation: "R23",
          semester: 4,
          consent_accepted: consent,
        }),
      });
      const text = await res.text();
      if (res.ok) {
        setStatus("Profile saved. Redirecting...");
        router.push("/dashboard");
      } else {
        setStatus(`Error ${res.status}: ${text}`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Network error");
    }
  }

  return (
    <main className="min-h-screen bg-[#090611] text-zinc-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-purple-500/30 bg-[#120c22] p-6 space-y-5">
        <h1 className="text-xl font-semibold text-purple-200">skillbuild</h1>
        <p className="text-sm text-zinc-400">
          LBRCE R23 · B.Tech CSE (AI &amp; ML) · Semester 4
        </p>

        {!email ? (
          <button
            onClick={() => login()}
            className="w-full rounded-lg bg-purple-600 hover:bg-purple-500 px-4 py-2.5 text-sm font-medium text-white"
          >
            Continue with Google
          </button>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">Signed in as {email}</p>
            <label className="flex items-start gap-2.5 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 accent-purple-500"
              />
              <span>
                I consent to storing my R23 study progress and quiz attempts in skillbuild.
              </span>
            </label>
            <button
              onClick={saveProfile}
              disabled={!consent}
              className="w-full rounded-lg bg-purple-600 disabled:opacity-40 hover:bg-purple-500 px-4 py-2.5 text-sm font-medium text-white"
            >
              Save &amp; Continue
            </button>
            {status && <p className="text-xs text-purple-300 break-words">{status}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
