"use client";

import { FormEvent, useState } from "react";
import type { BotLevel, PlayerColor, PublicGameState } from "@/lib/types";
import { BOT_LEVELS } from "@/lib/chess-bot";
import { saveOnlineSession } from "@/lib/client-session";

type Props = {
  onStartBot: (level: BotLevel, color: PlayerColor) => void;
  onEnterRoom: (
    game: PublicGameState,
    sessionToken: string,
    stateToken: string,
  ) => void;
};

type OnlineTab = "create" | "join";
type ColorChoice = "w" | "b" | "random";

export function Lobby({ onStartBot, onEnterRoom }: Props) {
  const [botLevel, setBotLevel] = useState<BotLevel>(2);
  const [colorChoice, setColorChoice] = useState<ColorChoice>("w");

  const [onlineTab, setOnlineTab] = useState<OnlineTab>("create");
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleStartOffline() {
    const chosen: PlayerColor =
      colorChoice === "random"
        ? Math.random() < 0.5
          ? "w"
          : "b"
        : colorChoice;
    onStartBot(botLevel, chosen);
  }

  async function handleOnlineSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: onlineTab === "create" ? "create" : "join",
          code: roomCode,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        game?: PublicGameState;
        sessionToken?: string;
        stateToken?: string;
      };

      if (!response.ok || !data.game || !data.sessionToken) {
        setError(data.error || "عملیات ناموفق بود.");
        return;
      }

      const stateToken = data.stateToken ?? "";
      saveOnlineSession({
        sessionToken: data.sessionToken,
        stateToken,
      });
      onEnterRoom(data.game, data.sessionToken, stateToken);
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-full flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl">
        <header className="mb-10 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--line-strong)] bg-[rgba(223,192,125,0.1)] text-3xl shadow-[0_12px_40px_rgba(223,192,125,0.15)]">
            ♔
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-[var(--gold)] sm:text-5xl">
            شطرنج کلاسیک
          </h1>
          <p className="mt-3 text-sm text-[var(--muted)] sm:text-base">
            بازی دونفره آنلاین با رمز اختصاصی یا رقابت آفلاین با هوش مصنوعی
          </p>
        </header>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="flex flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.4)] backdrop-blur-md">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-[var(--gold)]">
                  بازی آنلاین دونفره
                </h2>
                <span className="rounded-full border border-[var(--line)] bg-[rgba(223,192,125,0.08)] px-2.5 py-0.5 text-[11px] text-[var(--gold)]">
                  چنداتاقی
                </span>
              </div>
              <p className="mt-2 text-xs leading-6 text-[var(--muted)]">
                یک رمز دلخواه بسازید و برای حریف بفرستید، یا رمز اتاق ساخته‌شده
                را وارد کنید.
              </p>

              <div className="mt-5 grid grid-cols-2 rounded-xl border border-[var(--line)] bg-[rgba(0,0,0,0.22)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setOnlineTab("create");
                    setError("");
                  }}
                  className={`rounded-lg py-2 text-sm font-medium transition ${
                    onlineTab === "create"
                      ? "bg-[rgba(223,192,125,0.18)] text-[var(--gold)] shadow-sm"
                      : "text-[var(--muted)] hover:text-[var(--cream)]"
                  }`}
                >
                  ساخت اتاق جدید
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnlineTab("join");
                    setError("");
                  }}
                  className={`rounded-lg py-2 text-sm font-medium transition ${
                    onlineTab === "join"
                      ? "bg-[rgba(223,192,125,0.18)] text-[var(--gold)] shadow-sm"
                      : "text-[var(--muted)] hover:text-[var(--cream)]"
                  }`}
                >
                  ورود به اتاق
                </button>
              </div>

              <form onSubmit={handleOnlineSubmit} className="mt-5">
                <label
                  htmlFor="room-code"
                  className="mb-2 block text-xs font-medium text-[var(--muted)]"
                >
                  {onlineTab === "create"
                    ? "رمز دلخواه برای اتاق جدید"
                    : "رمز اتاق حریف"}
                </label>
                <input
                  id="room-code"
                  type="text"
                  dir="ltr"
                  value={roomCode}
                  onChange={(event) => setRoomCode(event.target.value)}
                  placeholder={
                    onlineTab === "create"
                      ? "مثلاً: ali-reza-99"
                      : "رمز اتاق را وارد کنید"
                  }
                  className="w-full rounded-xl border border-[var(--line)] bg-[rgba(8,14,11,0.85)] px-4 py-3 text-left font-mono text-sm text-[var(--cream)] outline-none transition focus:border-[var(--gold)] focus:ring-2 focus:ring-[rgba(223,192,125,0.18)]"
                  required
                  minLength={2}
                  maxLength={40}
                />

                {error ? (
                  <p
                    className="mt-3 rounded-lg border border-[rgba(232,160,160,0.3)] bg-[rgba(232,160,160,0.08)] px-3 py-2 text-xs text-[#f2b6b6]"
                    role="alert"
                  >
                    {error}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-5 w-full rounded-xl bg-[var(--gold)] px-4 py-3 text-sm font-bold text-[#181206] shadow-[0_8px_24px_rgba(223,192,125,0.2)] transition hover:bg-[var(--gold-strong)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading
                    ? "لطفاً صبر کنید..."
                    : onlineTab === "create"
                      ? "ساخت اتاق و شروع"
                      : "ورود به بازی"}
                </button>
              </form>
            </div>

            <p className="mt-5 border-t border-[var(--line)] pt-3 text-xs leading-6 text-[var(--muted)]">
              با خروج هر یک از بازیکنان، اتاق و اطلاعات بازی پاک شده و رمز دوباره
              آزاد می‌شود.
            </p>
          </section>

          <section className="flex flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.4)] backdrop-blur-md">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-[var(--gold)]">
                  بازی آفلاین با بات
                </h2>
                <span className="rounded-full border border-[var(--line)] bg-[rgba(223,192,125,0.08)] px-2.5 py-0.5 text-[11px] text-[var(--gold)]">
                  ۴ سطح
                </span>
              </div>
              <p className="mt-2 text-xs leading-6 text-[var(--muted)]">
                بدون نیاز به حریف — سطح هوش مصنوعی و رنگ مهره‌های خود را انتخاب
                کنید.
              </p>

              <div className="mt-5">
                <p className="mb-2 text-xs font-medium text-[var(--muted)]">
                  سطح دشواری بات
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {BOT_LEVELS.map((item) => (
                    <button
                      key={item.level}
                      type="button"
                      onClick={() => setBotLevel(item.level)}
                      className={`rounded-xl border p-3 text-right transition ${
                        botLevel === item.level
                          ? "border-[var(--gold)] bg-[rgba(223,192,125,0.14)] shadow-sm"
                          : "border-[var(--line)] bg-[rgba(0,0,0,0.16)] hover:border-[var(--line-strong)]"
                      }`}
                    >
                      <span className="block text-sm font-bold text-[var(--cream)]">
                        {item.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-5 text-[var(--muted)]">
                        {item.description}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-xs font-medium text-[var(--muted)]">
                  رنگ مهره‌ها
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: "w", label: "♔ سفید" },
                      { value: "b", label: "♚ سیاه" },
                      { value: "random", label: "🎲 تصادفی" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setColorChoice(item.value)}
                      className={`rounded-xl border py-2.5 text-sm font-medium transition ${
                        colorChoice === item.value
                          ? "border-[var(--gold)] bg-[rgba(223,192,125,0.16)] text-[var(--gold)]"
                          : "border-[var(--line)] bg-[rgba(0,0,0,0.16)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--cream)]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartOffline}
              className="mt-6 w-full rounded-xl bg-[var(--gold)] px-4 py-3 text-sm font-bold text-[#181206] shadow-[0_8px_24px_rgba(223,192,125,0.2)] transition hover:bg-[var(--gold-strong)]"
            >
              شروع بازی مقابل بات
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
