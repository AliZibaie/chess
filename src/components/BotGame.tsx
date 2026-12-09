"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, Square } from "chess.js";
import type { BotLevel, GameStatus, LastMove, PlayerColor } from "@/lib/types";
import { BOT_LEVELS, chooseBotMove } from "@/lib/chess-bot";
import { colorLabel } from "@/lib/status-text";
import {
  BotSessionData,
  clearBotSession,
  saveBotSession,
} from "@/lib/client-session";
import { InteractiveBoard } from "./InteractiveBoard";

type Props = {
  initialLevel: BotLevel;
  initialColor: PlayerColor;
  restored?: BotSessionData | null;
  onExit: () => void;
};

type Snapshot = {
  fen: string;
  lastMove: LastMove | null;
  moveHistory: string[];
};

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function computeStatus(chess: Chess): {
  status: GameStatus;
  winner: PlayerColor | "draw" | null;
} {
  if (chess.isCheckmate()) {
    return { status: "checkmate", winner: chess.turn() === "w" ? "b" : "w" };
  }
  if (chess.isStalemate()) {
    return { status: "stalemate", winner: "draw" };
  }
  if (
    chess.isDraw() ||
    chess.isThreefoldRepetition() ||
    chess.isInsufficientMaterial()
  ) {
    return { status: "draw", winner: "draw" };
  }
  return { status: "playing", winner: null };
}

export function BotGame({
  initialLevel,
  initialColor,
  restored = null,
  onExit,
}: Props) {
  const [level, setLevel] = useState<BotLevel>(restored?.level ?? initialLevel);
  const [playerColor, setPlayerColor] = useState<PlayerColor>(
    restored?.playerColor ?? initialColor,
  );
  const [fen, setFen] = useState(restored?.fen ?? START_FEN);
  const [lastMove, setLastMove] = useState<LastMove | null>(
    restored?.lastMove ?? null,
  );
  const [moveHistory, setMoveHistory] = useState<string[]>(
    restored?.moveHistory ?? [],
  );
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [resigned, setResigned] = useState(false);
  const [botThinking, setBotThinking] = useState(false);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    saveBotSession({
      level,
      playerColor,
      fen,
      lastMove,
      moveHistory,
    });
  }, [level, playerColor, fen, lastMove, moveHistory]);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const derived = useMemo(() => computeStatus(chess), [chess]);
  const status: GameStatus = resigned ? "resign" : derived.status;
  const winner: PlayerColor | "draw" | null = resigned
    ? playerColor === "w"
      ? "b"
      : "w"
    : derived.winner;
  const turn = chess.turn();
  const inCheck = chess.inCheck();
  const botColor: PlayerColor = playerColor === "w" ? "b" : "w";

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearTimer();
    if (status !== "playing" || turn !== botColor) {
      setBotThinking(false);
      return;
    }

    setBotThinking(true);
    timerRef.current = window.setTimeout(() => {
      const move = chooseBotMove(fen, level);
      if (move) {
        const nextChess = new Chess(fen);
        const applied = nextChess.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion ?? "q",
        });
        if (applied) {
          setFen(nextChess.fen());
          setLastMove({
            from: applied.from,
            to: applied.to,
            san: applied.san,
          });
          setMoveHistory((prev) => [...prev, applied.san]);
        }
      }
      setBotThinking(false);
    }, 280);

    return clearTimer;
  }, [fen, turn, botColor, status, level, clearTimer]);

  function handlePlayerMove(
    from: Square,
    to: Square,
    promotion?: "q" | "r" | "b" | "n",
  ) {
    if (status !== "playing" || turn !== playerColor || botThinking) return;

    const nextChess = new Chess(fen);
    const result = nextChess.move({
      from,
      to,
      promotion: promotion ?? "q",
    });
    if (!result) return;

    setSnapshots((prev) => [...prev, { fen, lastMove, moveHistory }]);
    setFen(nextChess.fen());
    setLastMove({ from: result.from, to: result.to, san: result.san });
    setMoveHistory((prev) => [...prev, result.san]);
  }

  function handleUndo() {
    if (snapshots.length === 0 || botThinking) return;
    clearTimer();
    const prev = snapshots[snapshots.length - 1];
    setSnapshots((list) => list.slice(0, -1));
    setFen(prev.fen);
    setLastMove(prev.lastMove);
    setMoveHistory(prev.moveHistory);
    setResigned(false);
  }

  function handleReset(newColor?: PlayerColor, newLevel?: BotLevel) {
    clearTimer();
    if (newColor) setPlayerColor(newColor);
    if (newLevel) setLevel(newLevel);
    setFen(START_FEN);
    setLastMove(null);
    setMoveHistory([]);
    setSnapshots([]);
    setResigned(false);
    setBotThinking(false);
  }

  function handleExit() {
    clearTimer();
    clearBotSession();
    onExit();
  }

  const levelInfo =
    BOT_LEVELS.find((item) => item.level === level) ?? BOT_LEVELS[1];

  const statusText = useMemo(() => {
    if (status === "checkmate") {
      return winner === playerColor
        ? "کیش و مات! شما برنده شدید."
        : "کیش و مات! بات برنده شد.";
    }
    if (status === "stalemate") return "پات — بازی مساوی شد.";
    if (status === "draw") return "تساوی طبق قواعد شطرنج.";
    if (status === "resign") return "شما تسلیم شدید. بات برنده شد.";
    if (botThinking) return "بات در حال فکر کردن...";
    if (inCheck) {
      return turn === "w" ? "کیش به شاه سفید" : "کیش به شاه سیاه";
    }
    return turn === playerColor ? "نوبت شماست" : "نوبت بات";
  }, [status, winner, playerColor, botThinking, inCheck, turn]);

  const pairs = [];
  for (let i = 0; i < moveHistory.length; i += 2) {
    pairs.push({
      n: i / 2 + 1,
      white: moveHistory[i],
      black: moveHistory[i + 1],
    });
  }

  const canMove = status === "playing" && turn === playerColor && !botThinking;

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
              آفلاین مقابل بات ({levelInfo.name}) — رنگ شما:{" "}
              {colorLabel(playerColor)}
            </p>
          </div>
          <p
            className={`text-sm sm:text-base ${
              inCheck && status === "playing"
                ? "text-[#f0b4b4]"
                : "text-[var(--cream)]"
            }`}
          >
            {statusText}
          </p>
        </div>

        <InteractiveBoard
          fen={fen}
          orientation={playerColor === "b" ? "black" : "white"}
          playerColor={playerColor}
          canMove={canMove}
          lastMove={lastMove}
          inCheck={inCheck}
          onMove={handlePlayerMove}
        />

        <p className="mt-3 text-xs text-[var(--muted)]">
          روی هر مهره کلیک کنید تا مسیرهای مجاز نمایش داده شود، یا مهره را بکشید
          و رها کنید.
        </p>
      </section>

      <aside className="w-full flex-1 border border-[var(--line)] bg-[rgba(18,28,22,0.72)] p-5 backdrop-blur-sm lg:sticky lg:top-8 lg:max-w-sm">
        <h2 className="font-[family-name:var(--font-display)] text-xl text-[var(--gold)]">
          بازی مقابل بات
        </h2>

        <div className="mt-4">
          <p className="mb-2 text-xs text-[var(--muted)]">سطح دشواری بات</p>
          <div className="grid grid-cols-4 gap-1.5">
            {BOT_LEVELS.map((item) => (
              <button
                key={item.level}
                type="button"
                onClick={() => setLevel(item.level)}
                className={`border px-2 py-1.5 text-xs transition ${
                  level === item.level
                    ? "border-[var(--gold)] bg-[rgba(212,175,106,0.16)] text-[var(--gold)]"
                    : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--gold)] hover:text-[var(--cream)]"
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
        </div>

        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2">
            <dt className="text-[var(--muted)]">وضعیت</dt>
            <dd>{statusText}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2">
            <dt className="text-[var(--muted)]">رنگ شما</dt>
            <dd>{colorLabel(playerColor)}</dd>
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
          <button
            type="button"
            disabled={snapshots.length === 0 || botThinking}
            onClick={handleUndo}
            className="border border-[var(--line)] px-4 py-2 text-sm transition hover:border-[var(--gold)] disabled:opacity-40"
          >
            برگشت حرکت قبلی
          </button>

          {status === "playing" ? (
            <button
              type="button"
              onClick={() => setResigned(true)}
              className="border border-[var(--line)] px-4 py-2 text-sm transition hover:border-[#e8a0a0] hover:text-[#e8a0a0]"
            >
              تسلیم
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => handleReset()}
            className="bg-[var(--gold)] px-4 py-2.5 text-sm font-medium text-[#1a1408] transition hover:bg-[#e4c27a]"
          >
            شروع مجدد
          </button>

          <button
            type="button"
            onClick={() => handleReset(playerColor === "w" ? "b" : "w")}
            className="border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--gold)] hover:text-[var(--cream)]"
          >
            تغییر رنگ ({playerColor === "w" ? "بازی با سیاه" : "بازی با سفید"})
          </button>

          <button
            type="button"
            onClick={handleExit}
            className="border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--gold)] hover:text-[var(--cream)]"
          >
            بازگشت به منوی اصلی
          </button>
        </div>
      </aside>
    </div>
  );
}
