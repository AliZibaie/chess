"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Chess, Square } from "chess.js";
import type { PublicGameState } from "@/lib/types";
import { colorLabel, getStatusText } from "@/lib/status-text";
import { clearOnlineSession, saveOnlineSession } from "@/lib/client-session";
import { InteractiveBoard } from "./InteractiveBoard";
import { GameOverModal } from "./GameOverModal";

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
  const [roomClosed, setRoomClosed] = useState(false);
  const [dismissedModal, setDismissedModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const stateTokenRef = useRef<string>(initialStateToken);
  const inFlightRef = useRef<boolean>(false);

  const isFinished =
    game.status === "checkmate" ||
    game.status === "stalemate" ||
    game.status === "draw" ||
    game.status === "resign";

  useEffect(() => {
    if (!isFinished) {
      setDismissedModal(false);
    }
  }, [isFinished]);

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
    if (inFlightRef.current || roomClosed) return;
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
      if (response.status === 410) {
        clearOnlineSession();
        setRoomClosed(true);
        setReconnecting(false);
        return;
      }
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
  }, [authHeaders, applyServerUpdate, roomClosed]);

  useEffect(() => {
    if (roomClosed) return;
    const id = window.setInterval(() => {
      void sync();
    }, 1000);
    return () => window.clearInterval(id);
  }, [sync, roomClosed]);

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
      if (response.status === 410) {
        clearOnlineSession();
        setRoomClosed(true);
        return null;
      }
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

  const statusText = roomClosed
    ? "حریف از اتاق خارج شد و بازی بسته شد."
    : getStatusText(game);
  const orientation = game.yourColor === "b" ? "black" : "white";
  const canMove =
    !busy &&
    !roomClosed &&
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
    <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 lg:flex-row lg:items-start lg:gap-10 lg:py-10">
      <section className="mx-auto w-full max-w-[min(92vw,640px)] flex-shrink-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-5 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[rgba(223,192,125,0.1)] text-xl">
              {game.yourColor === "b" ? "♚" : "♔"}
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-[var(--gold)]">
                شطرنج آنلاین
              </h1>
              <p className="text-xs text-[var(--muted)]">
                رنگ شما: {colorLabel(game.yourColor)}
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
              roomClosed
                ? "border-[rgba(232,160,160,0.4)] bg-[rgba(232,160,160,0.12)] text-[#f2b6b6]"
                : game.inCheck && game.status === "playing"
                  ? "border-[rgba(232,160,160,0.45)] bg-[rgba(220,58,58,0.16)] text-[#f7baba]"
                  : canMove
                    ? "border-[var(--gold)] bg-[rgba(223,192,125,0.14)] text-[var(--gold)]"
                    : "border-[var(--line)] bg-[rgba(0,0,0,0.25)] text-[var(--cream)]"
            }`}
          >
            {canMove ? (
              <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--gold)]" />
            ) : null}
            <span>{statusText}</span>
          </div>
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
          <p className="mt-3 text-sm text-[#f2b6b6]" role="alert">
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

      <aside className="w-full flex-1 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 shadow-[0_24px_70px_rgba(0,0,0,0.35)] backdrop-blur-md lg:sticky lg:top-8 lg:max-w-sm">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-4">
          <div>
            <p className="text-xs text-[var(--muted)]">رمز اتاق</p>
            <p
              dir="ltr"
              className="mt-0.5 font-mono text-lg font-bold tracking-wider text-[var(--gold)]"
            >
              {game.code}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="rounded-lg border border-[var(--line)] bg-[rgba(255,255,255,0.03)] px-3 py-1.5 text-xs font-medium text-[var(--cream)] transition hover:border-[var(--gold)]"
          >
            {copied ? "کپی شد ✓" : "کپی رمز"}
          </button>
        </div>

        <dl className="mt-4 space-y-2.5 text-sm">
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2.5">
            <dt className="text-[var(--muted)]">بازیکن سفید</dt>
            <dd className="font-medium">
              {game.whitePlayerId ? "حاضر ●" : "در انتظار..."}
            </dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2.5">
            <dt className="text-[var(--muted)]">بازیکن سیاه</dt>
            <dd className="font-medium">
              {game.blackPlayerId ? "حاضر ●" : "در انتظار..."}
            </dd>
          </div>
        </dl>

        <div className="mt-5">
          <h3 className="mb-2 text-xs font-medium text-[var(--muted)]">
            تاریخچه حرکات
          </h3>
          <div className="max-h-56 overflow-y-auto rounded-xl border border-[var(--line)] bg-[rgba(0,0,0,0.25)] p-3 font-mono text-sm leading-7">
            {pairs.length === 0 ? (
              <p className="font-sans text-xs text-[var(--muted)]">
                هنوز حرکتی ثبت نشده است.
              </p>
            ) : (
              pairs.map((pair) => (
                <div
                  key={pair.n}
                  className="grid grid-cols-[2rem_1fr_1fr] gap-2 rounded px-1.5 odd:bg-[rgba(255,255,255,0.02)]"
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
          {!roomClosed && game.yourColor && game.status === "playing" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void postAction({ action: "resign" })}
              className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-medium transition hover:border-[#e8a0a0] hover:text-[#f2b6b6] disabled:opacity-50"
            >
              تسلیم
            </button>
          ) : null}

          {!roomClosed && game.yourColor ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void postAction({ action: "reset" })}
              className="rounded-xl bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[#181206] transition hover:bg-[var(--gold-strong)] disabled:opacity-50"
            >
              شروع مجدد
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void handleLeave()}
            className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-medium text-[var(--muted)] transition hover:border-[var(--gold)] hover:text-[var(--cream)]"
          >
            {roomClosed ? "بازگشت به منو" : "خروج از اتاق و حذف بازی"}
          </button>
        </div>

        <p className="mt-5 text-xs leading-6 text-[var(--muted)]">
          با خروج هر یک از دو نفر، اطلاعات این اتاق پاک شده و رمز دوباره آزاد
          می‌شود.
        </p>
      </aside>

      {isFinished && !dismissedModal && !roomClosed ? (
        <GameOverModal
          status={game.status}
          winner={game.winner}
          yourColor={game.yourColor}
          moveCount={game.moveHistory.length}
          mode="online"
          onPlayAgain={() => {
            setDismissedModal(false);
            void postAction({ action: "reset" });
          }}
          onDismiss={() => setDismissedModal(true)}
          onExit={() => void handleLeave()}
        />
      ) : null}
    </div>
  );
}
