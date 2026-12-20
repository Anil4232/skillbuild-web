import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
);

export const USER_GEMINI_KEY_STORAGE = "skillbuild_user_gemini_key";

export function getUserGeminiKey(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(USER_GEMINI_KEY_STORAGE)?.trim() ?? "";
}

export function setUserGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  const cleaned = key.trim();
  if (cleaned) {
    window.localStorage.setItem(USER_GEMINI_KEY_STORAGE, cleaned);
  } else {
    window.localStorage.removeItem(USER_GEMINI_KEY_STORAGE);
  }
}

export const login = () =>
  supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo:
        typeof window !== "undefined" ? window.location.origin : undefined,
    },
  });

export async function api(path: string, options: RequestInit = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const userGeminiKey = getUserGeminiKey();
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  return fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, {
    ...options,
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(userGeminiKey ? { "X-User-Gemini-Key": userGeminiKey } : {}),
      ...(options.headers ?? {}),
    },
  });
}
