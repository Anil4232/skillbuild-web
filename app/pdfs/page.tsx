"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LegacyPdfsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/files");
  }, [router]);
  return (
    <main className="min-h-screen bg-[#090611] text-zinc-400 flex items-center justify-center text-xs">
      Redirecting to My Files...
    </main>
  );
}
