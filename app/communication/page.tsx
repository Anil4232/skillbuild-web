"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import CommunicationCoach from "@/components/CommunicationCoach";
import { supabase } from "@/lib/api";

export default function CommunicationPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [inSession, setInSession] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.push("/");
        return;
      }
      setReady(true);
    });
  }, [router]);

  return (
    <AppShell fullBleed={inSession}>
      {ready ? (
        <CommunicationCoach onSessionActiveChange={setInSession} />
      ) : (
        <div className="rounded-3xl border border-purple-100 bg-white/90 p-10 text-center shadow-sm">
          <p className="text-sm font-medium text-[#5b21b6]">
            Loading Communication Skills workspace...
          </p>
        </div>
      )}
    </AppShell>
  );
}
