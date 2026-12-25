"use client";

import { useEffect } from "react";

type PrivacyConditionsModalProps = {
  open: boolean;
  onClose: () => void;
};

export default function PrivacyConditionsModal({
  open,
  onClose,
}: PrivacyConditionsModalProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-conditions-title"
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-purple-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-purple-100 px-5 py-4">
          <div>
            <h2
              id="privacy-conditions-title"
              className="text-base font-bold text-[#140d29]"
            >
              SkillBuild Privacy Conditions
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Last updated: December 2026
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy conditions"
            className="rounded-lg px-2 py-1 text-lg leading-none text-slate-500 hover:bg-purple-50 hover:text-slate-900"
          >
            &times;
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-slate-700">
          <p>
            <strong className="text-[#140d29]">Age:</strong> You must be{" "}
            <strong className="text-[#140d29]">18 or older</strong> to create an
            account.
          </p>

          <p>
            <strong className="text-[#140d29]">What we save:</strong> Your name
            or username, email, study progress, test scores, and uploaded files.
            Your uploaded files stay private to your account.
          </p>

          <p>
            <strong className="text-[#140d29]">Voice (Speak mode):</strong> Your
            voice is used live only so the AI can hear and reply. SkillBuild
            does not save voice recordings&mdash;only the written text of the
            conversation and feedback. On the phone app, microphone permission
            is used only for live calls.
          </p>

          <p>
            <strong className="text-[#140d29]">AI processing:</strong> To give
            you answers and feedback, your messages, relevant parts of your
            uploaded files, and live Speak audio are sent to outside AI services
            (<strong className="text-[#140d29]">Google Gemini</strong>,{" "}
            <strong className="text-[#140d29]">Groq</strong>, and{" "}
            <strong className="text-[#140d29]">OpenRouter</strong>). Some AI
            services&mdash;especially on free tiers&mdash;may use what you send
            to improve their tools. AI answers can sometimes be wrong, so
            double-check important exam facts.
          </p>

          <p>
            <strong className="text-[#140d29]">Keep sensitive info out:</strong>{" "}
            Please do not type, upload, or say passwords, bank details, or ID
            numbers.
          </p>

          <p>
            <strong className="text-[#140d29]">
              Your privacy and control:
            </strong>{" "}
            SkillBuild does not sell your data or show ads. You can use{" "}
            <strong className="text-[#140d29]">Export data</strong> or
            permanently delete your account anytime in{" "}
            <strong className="text-[#140d29]">Settings</strong>.
          </p>
        </div>
      </div>
    </div>
  );
}
