"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Chess, Square } from "chess.js";
import type { PublicGameState } from "@/lib/types";
import { colorLabel, getStatusText } from "@/lib/status-text";
import { clearOnlineSession, saveOnlineSession } from "@/lib/client-session";
import { InteractiveBoard } from "./InteractiveBoard";

type Props = {
  initialGame: PublicGameState;
  sessionToken: string;
  initialStateToken: string;
  onExit: () => void;
};

export function ChessGame({
  initialGame,
  sessionToken,
  initialStateToken,
  onExit,
}: Props) {
  const [game, setGame] = useState<PublicGameState>(initialGame);
  const [error, setError] = useState("");
  const [reconnecting, setReconnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const stateTokenRef = useRef<string>(initialStateToken);
  const inFlightRef = useRef<boolean>(false);

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (sessionToken) {
      headers.Authorization = `Bearer ${sessionToken}`;
    }
    return headers;
  }, [sessionToken]);

  const applyServerUpdate = useCallback(
    (nextGame: PublicGameState, nextStateToken?: string) => {
      setGame((prev) => {
        if (nextGame.version >= prev.version || nextGame.fen !== prev.fen) {
          return nextGame;
        }
        return prev;
      });
      if (nextStateToken) {
        stateTokenRef.current = nextStateToken;
        if (sessionToken) {
          saveOnlineSession({ sessionToken, stateToken: nextStateToken });
        }
      }
    },
    [sessionToken],
  );

  const sync = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const response = await fetch("/api/game", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "sync",
          stateToken: stateTokenRef.current,
        }),
      });
      if (!response.ok) {
        setReconnecting(true);
        return;
      }
      const data = (await response.json()) as {
        game?: PublicGameState;
        stateToken?: string;
      };
      if (data.game) {
        applyServerUpdate(data.game, data.stateToken);
      }
      setReconnecting(false);
    } catch {
      setReconnecting(true);
    } finally {
      inFlightRef.current = false;
    }
  }, [authHeaders, applyServerUpdate]);

  useEffect(() => {
    const id = window.setInterval(() => {
      void sync();
    }, 1000);
    return () => window.clearInterval(id);
  }, [sync]);

  async function postAction(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/game", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          ...payload,
          stateToken: stateTokenRef.current,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        game?: PublicGameState;
        stateToken?: string;
      };
      if (!response.ok || !data.game) {
        setError(data.error || "خطا در انجام حرکت");
        return null;
      }
      applyServerUpdate(data.game, data.stateToken);
      setReconnecting(false);
      return data.game;
    } catch {
      setError("ارتباط با سرور موقتاً قطع شد. دوباره تلاش کنید.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(
    from: Square,
    to: Square,
    promotion?: "q" | "r" | "b" | "n",
  ) {
    const previous = game;
    const optimistic = new Chess(previous.fen);
    const applied = optimistic.move({
      from,
      to,
      promotion: promotion ?? "q",
    });

    if (applied) {
      setGame({
        ...previous,
        fen: optimistic.fen(),
        turn: optimistic.turn(),
        inCheck: optimistic.inCheck(),
        lastMove: { from: applied.from, to: applied.to, san: applied.san },
        moveHistory: [...previous.moveHistory, applied.san],
      });
    }

    const updated = await postAction({ action: "move", from, to, promotion });
    if (!updated) {
      setGame(previous);
    }
  }

  async function handleLeave() {
    try {
      await fetch("/api/game", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ action: "leave" }),
      });
    } catch {
      // leave locally even if offline
    }
    clearOnlineSession();
    onExit();
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(game.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      return;
    }
  }

  const statusText = getStatusText(game);
  const orientation = game.yourColor === "b" ? "black" : "white";
  const canMove =
    !busy &&
    game.playersReady &&
    game.status === "playing" &&
    game.yourColor === game.turn;

  const pairs = [];
  for (let i = 0; i < game.moveHistory.length; i += 2) {
    pairs.push({
      n: i / 2 + 1,
      white: game.moveHistory[i],
      black: game.moveHistory[i + 1],
    });
  }

  return (
    <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 lg:flex-row lg:items-start lg:gap-10 lg:py-12">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_20%,rgba(212,175,106,0.12),transparent_40%),radial-gradient(circle_at_80%_0%,rgba(46,90,60,0.35),transparent_45%)]" />

      <section className="mx-auto w-full max-w-[min(92vw,640px)] flex-shrink-0">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--gold)] sm:text-4xl">
              شطرنج
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              آنلاین — رنگ شما: {colorLabel(game.yourColor)}
            </p>
          </div>
          <p
            className={`text-sm sm:text-base ${
              game.inCheck && game.status === "playing"
                ? "text-[#f0b4b4]"
                : "text-[var(--cream)]"
            }`}
          >
            {statusText}
          </p>
        </div>

        <InteractiveBoard
          fen={game.fen}
          orientation={orientation}
          playerColor={game.yourColor}
          canMove={canMove}
          lastMove={game.lastMove}
          inCheck={game.inCheck}
          onMove={handleMove}
        />

        {error ? (
          <p className="mt-3 text-sm text-[#e8a0a0]" role="alert">
            {error}
          </p>
        ) : reconnecting ? (
          <p className="mt-3 text-xs text-[var(--gold)]">
            در حال همگام‌سازی مجدد با سرور...
          </p>
        ) : (
          <p className="mt-3 text-xs text-[var(--muted)]">
            روی هر مهره کلیک کنید تا مسیرهای مجاز نمایش داده شود، یا مهره را
            بکشید و رها کنید.
          </p>
        )}
      </section>

      <aside className="w-full flex-1 border border-[var(--line)] bg-[rgba(18,28,22,0.72)] p-5 backdrop-blur-sm lg:sticky lg:top-8 lg:max-w-sm">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-4">
          <div>
            <p className="text-xs text-[var(--muted)]">رمز اتاق</p>
            <p
              dir="ltr"
              className="mt-0.5 font-mono text-lg tracking-wider text-[var(--gold)]"
            >
              {game.code}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--cream)] transition hover:border-[var(--gold)]"
          >
            {copied ? "کپی شد" : "کپی رمز"}
          </button>
        </div>

        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2">
            <dt className="text-[var(--muted)]">وضعیت</dt>
            <dd>{statusText}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2">
            <dt className="text-[var(--muted)]">بازیکن سفید</dt>
            <dd>{game.whitePlayerId ? "حاضر" : "در انتظار..."}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2">
            <dt className="text-[var(--muted)]">بازیکن سیاه</dt>
            <dd>{game.blackPlayerId ? "حاضر" : "در انتظار..."}</dd>
          </div>
        </dl>

        <div className="mt-5">
          <h3 className="mb-2 text-sm text-[var(--muted)]">تاریخچه حرکات</h3>
          <div className="max-h-56 overflow-y-auto border border-[var(--line)] bg-[rgba(0,0,0,0.2)] p-3 font-mono text-sm leading-7">
            {pairs.length === 0 ? (
              <p className="text-[var(--muted)]">هنوز حرکتی ثبت نشده است.</p>
            ) : (
              pairs.map((pair) => (
                <div
                  key={pair.n}
                  className="grid grid-cols-[2rem_1fr_1fr] gap-2"
                >
                  <span className="text-[var(--muted)]">{pair.n}.</span>
                  <span>{pair.white}</span>
                  <span>{pair.black || ""}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {game.yourColor && game.status === "playing" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void postAction({ action: "resign" })}
              className="border border-[var(--line)] px-4 py-2 text-sm transition hover:border-[#e8a0a0] hover:text-[#e8a0a0] disabled:opacity-50"
            >
              تسلیم
            </button>
          ) : null}

          {game.yourColor ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void postAction({ action: "reset" })}
              className="bg-[var(--gold)] px-4 py-2.5 text-sm font-medium text-[#1a1408] transition hover:bg-[#e4c27a] disabled:opacity-50"
            >
              شروع مجدد
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void handleLeave()}
            className="border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--gold)] hover:text-[var(--cream)]"
          >
            خروج از اتاق
          </button>
        </div>

        <p className="mt-5 text-xs leading-6 text-[var(--muted)]">
          رمز اتاق را برای حریف بفرستید تا در بخش «ورود به اتاق» آن را وارد کند
          و بازی شروع شود.
        </p>
      </aside>
    </div>
  );
}
