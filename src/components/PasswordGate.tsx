"use client";

import { FormEvent, useState } from "react";

type Props = {
  onSuccess: () => void;
};

export function PasswordGate({ onSuccess }: Props) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(data.error || "ورود ناموفق بود.");
        return;
      }

      onSuccess();
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-full flex-1 items-center justify-center px-4 py-16">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(212,175,106,0.18),_transparent_55%),radial-gradient(ellipse_at_bottom,_rgba(20,60,40,0.55),_transparent_60%)]" />
      <div className="relative w-full max-w-md">
        <div className="mb-10 text-center">
          <p className="font-[family-name:var(--font-display)] text-5xl tracking-[0.08em] text-[var(--gold)] sm:text-6xl">
            شطرنج
          </p>
          <p className="mt-3 text-sm text-[var(--muted)] sm:text-base">
            شطرنج کلاسیک دونفره — فقط با رمز مشترک وارد شوید
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="border border-[var(--line)] bg-[rgba(18,28,22,0.78)] p-8 shadow-[0_24px_80px_rgba(0,0,0,0.35)] backdrop-blur-md"
        >
          <label
            htmlFor="password"
            className="mb-3 block text-sm text-[var(--muted)]"
          >
            رمز ورود
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full border border-[var(--line)] bg-[rgba(8,14,11,0.85)] px-4 py-3 text-[var(--cream)] outline-none transition focus:border-[var(--gold)]"
            placeholder="رمز مشترک را وارد کنید"
            required
          />

          {error ? (
            <p className="mt-3 text-sm text-[#e8a0a0]" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full bg-[var(--gold)] px-4 py-3 font-medium text-[#1a1408] transition hover:bg-[#e4c27a] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "در حال ورود..." : "ورود به میز شطرنج"}
          </button>
        </form>
      </div>
    </div>
  );
}
