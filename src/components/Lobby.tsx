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
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_rgba(212,175,106,0.16),_transparent_55%),radial-gradient(ellipse_at_bottom,_rgba(20,60,40,0.55),_transparent_60%)]" />

      <div className="w-full max-w-4xl">
        <header className="mb-10 text-center">
          <h1 className="font-[family-name:var(--font-display)] text-5xl tracking-[0.06em] text-[var(--gold)] sm:text-6xl">
            شطرنج
          </h1>
          <p className="mt-3 text-sm text-[var(--muted)] sm:text-base">
            شطرنج کلاسیک با قواعد کامل — آنلاین با دوستان یا آفلاین مقابل بات
          </p>
        </header>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="flex flex-col justify-between border border-[var(--line)] bg-[rgba(18,28,22,0.78)] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.35)] backdrop-blur-md">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--gold)]">
                بازی آنلاین دونفره
              </h2>
              <p className="mt-1.5 text-xs leading-6 text-[var(--muted)]">
                یک رمز دلخواه بسازید و به حریف بدهید، یا رمز اتاقی که ساخته شده
                را وارد کنید.
              </p>

              <div className="mt-5 grid grid-cols-2 border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => {
                    setOnlineTab("create");
                    setError("");
                  }}
                  className={`py-2.5 text-sm transition ${
                    onlineTab === "create"
                      ? "bg-[rgba(212,175,106,0.18)] text-[var(--gold)]"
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
                  className={`py-2.5 text-sm transition ${
                    onlineTab === "join"
                      ? "bg-[rgba(212,175,106,0.18)] text-[var(--gold)]"
                      : "text-[var(--muted)] hover:text-[var(--cream)]"
                  }`}
                >
                  ورود به اتاق
                </button>
              </div>

              <form onSubmit={handleOnlineSubmit} className="mt-5">
                <label
                  htmlFor="room-code"
                  className="mb-2 block text-xs text-[var(--muted)]"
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
                  className="w-full border border-[var(--line)] bg-[rgba(8,14,11,0.85)] px-4 py-3 text-left font-mono text-[var(--cream)] outline-none transition focus:border-[var(--gold)]"
                  required
                  minLength={2}
                  maxLength={40}
                />

                {error ? (
                  <p className="mt-3 text-sm text-[#e8a0a0]" role="alert">
                    {error}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-5 w-full bg-[var(--gold)] px-4 py-3 text-sm font-medium text-[#1a1408] transition hover:bg-[#e4c27a] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading
                    ? "لطفاً صبر کنید..."
                    : onlineTab === "create"
                      ? "ساخت اتاق و شروع"
                      : "ورود به بازی"}
                </button>
              </form>
            </div>

            <p className="mt-5 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
              اگر رمزی قبلاً انتخاب شده باشد، سیستم اخطار می‌دهد تا رمز دیگری
              انتخاب کنید.
            </p>
          </section>

          <section className="flex flex-col justify-between border border-[var(--line)] bg-[rgba(18,28,22,0.78)] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.35)] backdrop-blur-md">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--gold)]">
                بازی آفلاین با بات
              </h2>
              <p className="mt-1.5 text-xs leading-6 text-[var(--muted)]">
                بدون نیاز به حریف — سطح هوش مصنوعی و رنگ خود را انتخاب کنید.
              </p>

              <div className="mt-5">
                <p className="mb-2 text-xs text-[var(--muted)]">
                  سطح دشواری بات
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {BOT_LEVELS.map((item) => (
                    <button
                      key={item.level}
                      type="button"
                      onClick={() => setBotLevel(item.level)}
                      className={`border p-2.5 text-right transition ${
                        botLevel === item.level
                          ? "border-[var(--gold)] bg-[rgba(212,175,106,0.14)]"
                          : "border-[var(--line)] hover:border-[var(--gold)]"
                      }`}
                    >
                      <span className="block text-sm font-medium text-[var(--cream)]">
                        {item.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
                        {item.description}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-xs text-[var(--muted)]">رنگ مهره‌ها</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: "w", label: "سفید" },
                      { value: "b", label: "سیاه" },
                      { value: "random", label: "تصادفی" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setColorChoice(item.value)}
                      className={`border py-2 text-sm transition ${
                        colorChoice === item.value
                          ? "border-[var(--gold)] bg-[rgba(212,175,106,0.16)] text-[var(--gold)]"
                          : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--gold)] hover:text-[var(--cream)]"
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
              className="mt-6 w-full bg-[var(--gold)] px-4 py-3 text-sm font-medium text-[#1a1408] transition hover:bg-[#e4c27a]"
            >
              شروع بازی مقابل بات
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
