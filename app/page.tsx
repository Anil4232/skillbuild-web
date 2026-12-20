"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  GraduationCap,
  Zap,
  Target,
  BarChart3,
  BookOpen,
  Sparkles,
  ArrowLeft,
} from "lucide-react";
import { api, supabase } from "@/lib/api";

type AuthView =
  | "login"
  | "forgot-email"
  | "forgot-otp"
  | "forgot-reset"
  | "signup-google"
  | "signup-complete";

export default function HomePage() {
  const router = useRouter();

  const [checkingSession, setCheckingSession] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [isOnboarded, setIsOnboarded] = useState(false);

  const [view, setView] = useState<AuthView>("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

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
              setProfileName(
                prof.username || metaName || session.user.email || "Student"
              );
            } else {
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
      setNotice(
        `A 6-digit OTP has been sent to ${email}. Enter it below to reset your password.`
      );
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
      setError(
        err instanceof Error ? err.message : "Failed to update password"
      );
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
            typeof window !== "undefined"
              ? `${window.location.origin}/`
              : undefined,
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
        setError(
          `Profile setup failed (${profRes.status}): ${await profRes.text()}`
        );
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
    setView("login");
    resetMessages();
  }

  const canSubmitSignup =
    username.trim().length >= 2 &&
    signupPassword.length >= 6 &&
    privacyAccepted &&
    !busy;

  return (
    <main className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#f6f3ff] via-[#faf9ff] to-[#efeaff] text-slate-900 selection:bg-purple-200">
      {/* Decorative soft corner shapes */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-violet-300/35 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-28 -right-20 h-96 w-96 rounded-full bg-gradient-to-tl from-purple-700/30 via-violet-500/20 to-transparent blur-xl" />

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-12 px-6 py-12 lg:flex-row lg:items-center lg:justify-between">
        {/* Left Brand & Personal AI Value Column */}
        <section className="max-w-xl space-y-7">
          {/* Logo */}
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-purple-800 text-white shadow-lg shadow-purple-500/25">
              <GraduationCap className="h-8 w-8" />
            </div>
            <span className="text-4xl font-extrabold tracking-tight text-slate-900">
              Skill<span className="text-purple-700">Build</span>
            </span>
          </div>

          {/* Headline & Personal AI Tagline */}
          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Learn Smarter.{" "}
              <span className="relative inline-block text-purple-700">
                Score Higher.
                <span className="mt-1 block h-1.5 w-full rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-500" />
              </span>
            </h1>
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
              Your personal AI study companion — structured notes, interactive
              practice tests, private file Q&amp;A, and adaptive guidance
              tailored to the way you learn.
            </p>
          </div>

          {/* Clean Visual Feature Card */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-purple-200/70 bg-white/80 p-4 shadow-sm backdrop-blur">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Personal AI Tutor
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Step-by-step explanations and instant doubt clearing.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-purple-200/70 bg-white/80 p-4 shadow-sm backdrop-blur">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Smart Study Workspace
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Upload your own notes, test weak areas, and track mastery.
                </p>
              </div>
            </div>
          </div>

          {/* Bottom 3-Pillar Strip */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-1 text-sm font-medium text-slate-700">
            <span className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-purple-700" />
              Study Smart
            </span>
            <span className="text-slate-300">|</span>
            <span className="flex items-center gap-2">
              <Target className="h-4 w-4 text-purple-700" />
              Practice Better
            </span>
            <span className="text-slate-300">|</span>
            <span className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-purple-700" />
              Achieve More
            </span>
          </div>
        </section>

        {/* Right Auth Card */}
        <section className="w-full max-w-md rounded-3xl border border-purple-100 bg-white p-8 shadow-xl shadow-purple-950/10 sm:p-10">
          {checkingSession ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Checking your session...
            </p>
          ) : isOnboarded && userEmail ? (
            <div className="space-y-5 text-center">
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-purple-700">
                  Signed in
                </p>
                <h2 className="text-2xl font-bold text-slate-900">
                  {profileName}
                </h2>
                <p className="text-sm text-slate-500">{userEmail}</p>
              </div>
              <button
                onClick={() => router.push("/dashboard")}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 py-3.5 text-sm font-semibold text-white shadow-md shadow-purple-700/25 transition hover:brightness-105"
              >
                Open Dashboard →
              </button>
              <button
                onClick={handleSignOut}
                className="w-full rounded-xl border border-slate-200 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {error}
                </div>
              )}
              {notice && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
                  {notice}
                </div>
              )}

              {/* 1. Main Login Form */}
              {view === "login" && (
                <>
                  <div className="text-center">
                    <h2 className="text-3xl font-bold tracking-tight text-slate-900">
                      Welcome Back!
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-500">
                      Sign in to continue your journey with SkillBuild
                    </p>
                  </div>

                  <form onSubmit={handleEmailLogin} className="space-y-4">
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Email Address"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-3.5 pl-11 pr-4 text-sm text-slate-900 outline-none transition focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-600/10"
                      />
                    </div>

                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Password"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-3.5 pl-11 pr-12 text-sm text-slate-900 outline-none transition focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-600/10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setResetEmail(loginEmail);
                          setView("forgot-email");
                        }}
                        className="text-xs font-medium text-purple-700 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 py-3.5 text-sm font-semibold text-white shadow-md shadow-purple-700/25 transition hover:brightness-105 disabled:opacity-60"
                    >
                      <LogIn className="h-4 w-4" />
                      {busy ? "Signing in..." : "Login"}
                    </button>
                  </form>

                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span>New to SkillBuild?</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      setView("signup-google");
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-purple-300 bg-white py-3 text-sm font-semibold text-purple-700 transition hover:bg-purple-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    Create a new account
                  </button>
                </>
              )}

              {/* 2A. Forgot Password — Step 1: Send OTP */}
              {view === "forgot-email" && (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-900">
                      Forgot Password
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        resetMessages();
                        setView("login");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Back
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Enter your registered email and we&apos;ll send a 6-digit
                    OTP to reset your password.
                  </p>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-600/10"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 py-3 text-sm font-semibold text-white shadow-md shadow-purple-700/20 transition hover:brightness-105 disabled:opacity-60"
                  >
                    {busy ? "Sending OTP..." : "Send OTP"}
                  </button>
                </form>
              )}

              {/* 2B. Forgot Password — Step 2: Verify OTP */}
              {view === "forgot-otp" && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-900">
                      Enter OTP
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        resetMessages();
                        setView("forgot-email");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Change Email
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-center font-mono text-base tracking-widest text-slate-900 outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-600/10"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 py-3 text-sm font-semibold text-white shadow-md shadow-purple-700/20 transition hover:brightness-105 disabled:opacity-60"
                  >
                    {busy ? "Verifying..." : "Verify OTP"}
                  </button>
                </form>
              )}

              {/* 2C. Forgot Password — Step 3: Set New Password */}
              {view === "forgot-reset" && (
                <form onSubmit={handleSaveNewPassword} className="space-y-4">
                  <h2 className="text-xl font-bold text-slate-900">
                    Reset Password
                  </h2>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-600">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-600/10"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-600">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-600/10"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {busy ? "Saving..." : "Save & Open Dashboard"}
                  </button>
                </form>
              )}

              {/* 3A. Create Account — Step 1: Google Verification */}
              {view === "signup-google" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-900">
                      Create a New Account
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        resetMessages();
                        setView("login");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Back
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-500">
                    Verify your email with Google first, then choose your
                    username and password for SkillBuild.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleContinueWithGoogle}
                    className="w-full rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 py-3.5 text-sm font-semibold text-white shadow-md shadow-purple-700/20 transition hover:brightness-105 disabled:opacity-60"
                  >
                    {busy ? "Redirecting to Google..." : "Continue with Google"}
                  </button>
                </div>
              )}

              {/* 3B. Create Account — Step 2: Username + Password + Privacy */}
              {view === "signup-complete" && (
                <form onSubmit={handleCompleteSignup} className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold text-slate-900">
                      Finish Creating Your Account
                    </h2>
                    {userEmail && (
                      <p className="text-xs font-medium text-purple-700">
                        Google verified: {userEmail}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-600">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Choose a display name"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-600/10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-600">
                      Set Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-600/10"
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={privacyAccepted}
                      onChange={(e) => setPrivacyAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-purple-600"
                    />
                    <span>
                      I confirm I am 18+ and accept the SkillBuild privacy
                      conditions (my uploaded files stay private to my account,
                      and I can export or delete my data anytime in Settings).
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={!canSubmitSignup}
                    className="w-full rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 py-3 text-sm font-semibold text-white shadow-md shadow-purple-700/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy ? "Creating Account..." : "Create Account"}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}