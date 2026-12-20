"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LegacyPdfsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/files");
  }, [router]);
  return (
    <main className="min-h-screen bg-[#f6f3ff] text-slate-500 flex items-center justify-center text-xs">
      Redirecting to My Files...
    </main>
  );
}
