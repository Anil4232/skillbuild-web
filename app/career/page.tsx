"use client";

import AppShell from "@/components/AppShell";
import { FolderGit2, FileText, Mic, Compass } from "lucide-react";

const CAREER_MODULES = [
  {
    title: "Project Mentor & Lab Viva",
    desc: "Architecture guidance, debugging help, lab preparation, and AI viva practice.",
    icon: FolderGit2,
  },
  {
    title: "ATS Resume Builder",
    desc: "Clean project descriptions, skills layout, and honest ATS-friendly reviews.",
    icon: FileText,
  },
  {
    title: "Interview Simulator",
    desc: "Technical and HR mock interviews with structured feedback and improved answers.",
    icon: Mic,
  },
  {
    title: "Career Roadmaps",
    desc: "Personalized paths for Full-Stack, AI/ML, Backend, and Data roles.",
    icon: Compass,
  },
];

export default function CareerHubPage() {
  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#140d29]">
            Build &amp; Career
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Projects, lab viva prep, resume reviews, and placement interview practice.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CAREER_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <div key={mod.title} className="sb-card p-6 space-y-3 opacity-90">
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-purple-100 text-purple-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-[11px] font-semibold text-purple-700">
                    Coming Soon
                  </span>
                </div>
                <h2 className="text-lg font-bold text-[#140d29]">{mod.title}</h2>
                <p className="text-xs leading-relaxed text-slate-600">
                  {mod.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}