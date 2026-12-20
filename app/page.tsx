"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, supabase } from "@/lib/api";

type AuthView =
  | "choice"
  | "login"
  | "forgot-email"
  | "forgot-otp"
  | "forgot-reset"
  | "signup-google"
  | "signup-complete";

const FEATURES = [
  {
    title: "R23 Semester 4 Syllabus",
    desc: "All 9 CSE (AI & ML) subjects organized unit-by-unit. Show only the subjects you need.",
    badge: "9 Subjects",
  },
  {
    title: "Guided AI Tutor",
    desc: "Hint-first beginner mode, R23 exam answers, and English + Telugu explanations.",
    badge: "AI Tutor",
  },
  {
    title: "My Files (Private RAG)",
    desc: "Upload PDFs, PPTX slides, Word docs, Excel sheets, or board photos for cited answers.",
    badge: "Multi-Format",
  },
  {
    title: "Timed Mock Tests",
    desc: "Server-graded unit & full-subject MCQ exams with instant unit-wise weak-spot analysis.",
    badge: "Exam Mode",
  },
  {
    title: "2 / 5 / 10-Mark Exam Grader",
    desc: "Write descriptive university answers and get rubric scores, missing keywords & model outlines.",
    badge: "Rubric AI",
  },
  {
    title: "Weak-Topic Radar",
    desc: "Tracks completed topics and automatically flags anything below 70% quiz accuracy.",
    badge: "Mastery",
  },
];

export default function HomePage() {
  const router = useRouter();

  const [checkingSession, setCheckingSession] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [isOnboarded, setIsOnboarded] = useState(false);

  const [view, setView] = useState<AuthView>("choice");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Forgot password (OTP -> Reset) state
  const [resetEmail, setResetEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Create account (post-Google) state
  const [username, setUsername] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const { data } = await supabase.auth.getSession();
        const session = data.session;
        if (!active) return;

        if (session?.user) {
          setUserEmail(session.user.email ?? null);
          const metaName =
            (session.user.user_metadata?.full_name as string | undefined) ||
            (session.user.user_metadata?.name as string | undefined) ||
            "";
          if (metaName) setUsername(metaName);

          const profRes = await api("/me/profile");
          if (profRes.ok) {
            const profJson = await profRes.json();
            const prof = profJson?.profile;
            if (prof?.consent_accepted && prof?.is_adult && prof?.consent_at) {
              setIsOnboarded(true);
              setProfileName(prof.username || metaName || session.user.email || "Student");
            } else {
              // Signed in with Google but hasn't finished username + password + privacy step
              setIsOnboarded(false);
              setView("signup-complete");
            }
          } else {
            setView("signup-complete");
          }
        }
      } catch {
        // Ignore transient startup error
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  function resetMessages() {
    setError("");
    setNotice("");
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    resetMessages();
    if (!loginEmail.trim() || !loginPassword) {
      setError("Please enter both email and password.");
      return;
    }

    setBusy(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (signInErr) {
        setError(signInErr.message);
        return;
      }

      const profRes = await api("/me/profile");
      if (profRes.ok) {
        const prof = (await profRes.json())?.profile;
        if (prof?.consent_accepted && prof?.is_adult && prof?.consent_at) {
          router.push("/dashboard");
          return;
        }
      }
      setUserEmail(loginEmail.trim());
      setView("signup-complete");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    resetMessages();
    const email = resetEmail.trim();
    if (!email) {
      setError("Enter your registered email address.");
      return;
    }

    setBusy(true);
    try {
      const { error: otpErr } = await supabase.auth.resetPasswordForEmail(email);
      if (otpErr) {
        setError(otpErr.message);
        return;
      }
      setNotice(`An OTP has been sent to ${email}. Enter it below to reset your password.`);
      setView("forgot-otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    resetMessages();
    const token = otpCode.trim();
    if (token.length < 6) {
      setError("Please enter the 6-digit OTP from your email.");
      return;
    }

    setBusy(true);
    try {
      const { error: verErr } = await supabase.auth.verifyOtp({
        email: resetEmail.trim(),
        token,
        type: "recovery",
      });
      if (verErr) {
        setError(verErr.message);
        return;
      }
      setNotice("OTP verified. Set your new password below.");
      setView("forgot-reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNewPassword(e: React.FormEvent) {
    e.preventDefault();
    resetMessages();
    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { error: updErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updErr) {
        setError(updErr.message);
        return;
      }
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setBusy(false);
    }
  }

  async function handleContinueWithGoogle() {
    resetMessages();
    setBusy(true);
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo:
            typeof window !== "undefined" ? `${window.location.origin}/` : undefined,
        },
      });
      if (oauthErr) {
        setError(oauthErr.message);
        setBusy(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
      setBusy(false);
    }
  }

  async function handleCompleteSignup(e: React.FormEvent) {
    e.preventDefault();
    resetMessages();
    if (!username.trim()) {
      setError("Please enter a username.");
      return;
    }
    if (signupPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (!privacyAccepted) {
      setError("Please accept the privacy conditions to continue.");
      return;
    }

    setBusy(true);
    try {
      const { error: passErr } = await supabase.auth.updateUser({
        password: signupPassword,
        data: { username: username.trim() },
      });
      if (passErr) {
        setError(passErr.message);
        return;
      }

      const profRes = await api("/me/profile", {
        method: "PUT",
        body: JSON.stringify({
          username: username.trim(),
          regulation: "R23",
          semester: 4,
          consent_accepted: true,
          is_adult: true,
          consent_version: "v1.0",
        }),
      });
      if (!profRes.ok) {
        setError(`Profile setup failed (${profRes.status}): ${await profRes.text()}`);
        return;
      }

      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account creation failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setUserEmail(null);
    setProfileName(null);
    setIsOnboarded(false);
    setView("choice");
    resetMessages();
  }

  const canSubmitSignup =
    username.trim().length >= 2 && signupPassword.length >= 6 && privacyAccepted && !busy;

  return (
    <main className="min-h-screen bg-[#090611] text-zinc-100 selection:bg-purple-500/30">
      {/* Subtle Top Glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-purple-700/20 via-fuchsia-700/5 to-transparent" />

      <div className="relative max-w-5xl mx-auto px-6 py-10 md:py-14 space-y-12">
        {/* Top Brand Header */}
        <header className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/35 bg-purple-950/40 px-3.5 py-1 text-[11px] font-medium text-purple-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            LBRCE · JNTUK R23 · B.Tech CSE (AI &amp; ML) · Semester 4
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight bg-gradient-to-r from-white via-purple-200 to-fuchsia-300 bg-clip-text text-transparent">
            SkillBuild
          </h1>
          <p className="text-sm md:text-base text-zinc-300 max-w-2xl mx-auto">
            Your personal AI study companion built for R23 B.Tech mastery — structured syllabus notes, private file RAG, timed mock tests, and rubric-graded exam practice in one workspace.
          </p>
        </header>

        {/* Full-Width Feature Overview */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-purple-500/20 bg-[#120c22]/90 p-5 space-y-2 hover:border-purple-400/45 transition"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-purple-100">{f.title}</h2>
                <span className="rounded-full border border-purple-500/30 bg-purple-950/50 px-2 py-0.5 text-[10px] font-medium text-purple-300">
                  {f.badge}
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </section>

        {/* Clean Auth Box */}
        <section id="auth-box" className="max-w-md mx-auto">
          <div className="rounded-2xl border border-purple-500/35 bg-[#120c22] p-6 md:p-7 shadow-2xl shadow-purple-950/40 space-y-5">
            {checkingSession ? (
              <p className="text-center text-xs text-zinc-400 py-4">
                Checking your session...
              </p>
            ) : isOnboarded && userEmail ? (
              <div className="space-y-4 text-center">
                <div className="space-y-1">
                  <p className="text-xs text-purple-300">Signed in as</p>
                  <p className="text-base font-semibold text-zinc-100">
                    {profileName}
                  </p>
                  <p className="text-xs text-zinc-400">{userEmail}</p>
                </div>
                <button
                  onClick={() => router.push("/dashboard")}
                  className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 px-4 py-2.5 text-sm font-medium text-white transition"
                >
                  Open Dashboard →
                </button>
                <button
                  onClick={handleSignOut}
                  className="w-full rounded-xl border border-purple-500/30 px-4 py-2 text-xs text-zinc-300 hover:bg-purple-500/10 transition"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <>
                {error && (
                  <div className="rounded-xl border border-red-500/35 bg-red-950/35 p-3 text-xs text-red-200">
                    {error}
                  </div>
                )}
                {notice && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/35 p-3 text-xs text-emerald-200">
                    {notice}
                  </div>
                )}

                {/* 1. Initial Choice: Clean Login Button + Create a New Account Link */}
                {view === "choice" && (
                  <div className="space-y-4 text-center">
                    <div className="space-y-1">
                      <h2 className="text-lg font-semibold text-zinc-100">
                        Ready to study?
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Sign in to continue your Semester 4 preparation.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        resetMessages();
                        setView("login");
                      }}
                      className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 px-4 py-3 text-sm font-semibold text-white transition"
                    >
                      Login
                    </button>
                    <p className="text-xs text-zinc-400">
                      New to SkillBuild?{" "}
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setView("signup-google");
                        }}
                        className="text-purple-300 hover:text-purple-200 underline underline-offset-2 font-medium"
                      >
                        Create a new account
                      </button>
                    </p>
                  </div>
                )}

                {/* 2. Email & Password Login */}
                {view === "login" && (
                  <form onSubmit={handleEmailLogin} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold text-zinc-100">Login</h2>
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setView("choice");
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-200"
                      >
                        ← Back
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-zinc-300">Email</label>
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-purple-500/30 bg-[#090611] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs text-zinc-300">Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            resetMessages();
                            setResetEmail(loginEmail);
                            setView("forgot-email");
                          }}
                          className="text-[11px] text-purple-300 hover:text-purple-200 underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-xl border border-purple-500/30 bg-[#090611] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-white transition"
                    >
                      {busy ? "Signing in..." : "Login"}
                    </button>

                    <p className="text-center text-xs text-zinc-400">
                      Don&apos;t have an account?{" "}
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setView("signup-google");
                        }}
                        className="text-purple-300 hover:text-purple-200 underline"
                      >
                        Create a new account
                      </button>
                    </p>
                  </form>
                )}

                {/* 3A. Forgot Password — Step 1: Send OTP */}
                {view === "forgot-email" && (
                  <form onSubmit={handleSendOtp} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold text-zinc-100">
                        Forgot Password
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setView("login");
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-200"
                      >
                        ← Back
                      </button>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Enter your account email and we will send a 6-digit OTP to reset your password.
                    </p>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-purple-500/30 bg-[#090611] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-white transition"
                    >
                      {busy ? "Sending OTP..." : "Send OTP"}
                    </button>
                  </form>
                )}

                {/* 3B. Forgot Password — Step 2: Verify OTP */}
                {view === "forgot-otp" && (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold text-zinc-100">
                        Enter OTP
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setView("forgot-email");
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-200"
                      >
                        ← Change Email
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      className="w-full rounded-xl border border-purple-500/30 bg-[#090611] px-3.5 py-2.5 text-sm font-mono tracking-widest text-center text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-white transition"
                    >
                      {busy ? "Verifying..." : "Verify OTP"}
                    </button>
                  </form>
                )}

                {/* 3C. Forgot Password — Step 3: Set New Password & Save */}
                {view === "forgot-reset" && (
                  <form onSubmit={handleSaveNewPassword} className="space-y-4">
                    <h2 className="text-base font-semibold text-zinc-100">
                      Reset Password
                    </h2>
                    <div className="space-y-1.5">
                      <label className="text-xs text-zinc-300">New Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full rounded-xl border border-purple-500/30 bg-[#090611] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs text-zinc-300">Confirm Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full rounded-xl border border-purple-500/30 bg-[#090611] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-white transition"
                    >
                      {busy ? "Saving..." : "Save & Open Dashboard"}
                    </button>
                  </form>
                )}

                {/* 4A. Create New Account — Step 1: Continue with Google */}
                {view === "signup-google" && (
                  <div className="space-y-4 text-center">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold text-zinc-100">
                        Create a New Account
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setView("choice");
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-200"
                      >
                        ← Back
                      </button>
                    </div>
                    <p className="text-xs text-zinc-400 text-left">
                      Verify your email with Google first, then pick your username and password.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleContinueWithGoogle}
                      className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-3 text-sm font-semibold text-white transition"
                    >
                      {busy ? "Redirecting to Google..." : "Continue with Google"}
                    </button>
                  </div>
                )}

                {/* 4B. Create New Account — Step 2: Username + Set Password + Privacy Checkbox */}
                {view === "signup-complete" && (
                  <form onSubmit={handleCompleteSignup} className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-semibold text-zinc-100">
                        Finish Creating Your Account
                      </h2>
                      {userEmail && (
                        <p className="text-xs text-purple-300">
                          Google verified: {userEmail}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-zinc-300">Username</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Choose a display name"
                        className="w-full rounded-xl border border-purple-500/30 bg-[#090611] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-zinc-300">Set Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="Minimum 6 characters (for future email login)"
                        className="w-full rounded-xl border border-purple-500/30 bg-[#090611] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-400 focus:outline-none"
                      />
                    </div>

                    <label className="flex items-start gap-2.5 rounded-xl border border-purple-500/20 bg-[#090611] p-3 text-[11px] text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={privacyAccepted}
                        onChange={(e) => setPrivacyAccepted(e.target.checked)}
                        className="mt-0.5 accent-purple-500 h-4 w-4 shrink-0"
                      />
                      <span>
                        I confirm I am 18+ and accept the SkillBuild privacy conditions (my uploaded files stay private to my account, and I can export or delete my data anytime in Settings).
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={!canSubmitSignup}
                      className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white transition"
                    >
                      {busy ? "Creating Account..." : "Create Account"}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
