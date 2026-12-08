"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess, Square } from "chess.js";
import type { PublicGameState } from "@/lib/types";
import { colorLabel, getStatusText } from "@/lib/status-text";
import { PromotionDialog } from "./PromotionDialog";

const Chessboard = dynamic(
  () => import("react-chessboard").then((mod) => mod.Chessboard),
  {
    ssr: false,
    loading: () => (
      <div className="aspect-square w-full animate-pulse bg-[rgba(255,255,255,0.04)]" />
    ),
  },
);

type PendingPromotion = {
  from: Square;
  to: Square;
};

type Props = {
  onLogout: () => void;
};

export function ChessGame({ onLogout }: Props) {
  const [game, setGame] = useState<PublicGameState | null>(null);
  const [error, setError] = useState("");
  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/game");
    if (response.status === 401) {
      onLogout();
      return;
    }
    if (!response.ok) return;
    const data = (await response.json()) as PublicGameState;
    setGame(data);
  }, [onLogout]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => {
      void refresh();
    }, 900);
    return () => window.clearInterval(id);
  }, [refresh]);

  const localChess = useMemo(() => {
    if (!game) return null;
    return new Chess(game.fen);
  }, [game]);

  const optionSquares = useMemo(() => {
    if (!game?.lastMove) return {};
    return {
      [game.lastMove.from]: { background: "rgba(212, 175, 106, 0.35)" },
      [game.lastMove.to]: { background: "rgba(212, 175, 106, 0.5)" },
    };
  }, [game]);

  async function postAction(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "خطا در انجام حرکت");
        return null;
      }
      setGame(data as PublicGameState);
      return data as PublicGameState;
    } catch {
      setError("ارتباط با سرور قطع شد.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function isPromotionMove(from: Square, to: Square): boolean {
    if (!localChess) return false;
    const piece = localChess.get(from);
    if (!piece || piece.type !== "p") return false;
    const rank = to[1];
    return (
      (piece.color === "w" && rank === "8") ||
      (piece.color === "b" && rank === "1")
    );
  }

  function canMove(): boolean {
    if (!game || busy) return false;
    if (!game.playersReady || game.status !== "playing") return false;
    return game.yourColor === game.turn;
  }

  function onPieceDrop({
    sourceSquare,
    targetSquare,
  }: {
    sourceSquare: string;
    targetSquare: string | null;
  }): boolean {
    if (!targetSquare || !canMove() || !localChess) return false;

    const from = sourceSquare as Square;
    const to = targetSquare as Square;
    const test = new Chess(localChess.fen());
    const legal = test
      .moves({ verbose: true })
      .some((move) => move.from === from && move.to === to);

    if (!legal) return false;

    if (isPromotionMove(from, to)) {
      setPendingPromotion({ from, to });
      return false;
    }

    void postAction({ action: "move", from, to });
    return true;
  }

  async function handlePromotion(piece: "q" | "r" | "b" | "n") {
    if (!pendingPromotion) return;
    await postAction({
      action: "move",
      from: pendingPromotion.from,
      to: pendingPromotion.to,
      promotion: piece,
    });
    setPendingPromotion(null);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  }

  if (!game) {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center text-[var(--muted)]">
        در حال بارگذاری میز شطرنج...
      </div>
    );
  }

  const statusText = getStatusText(game);
  const orientation = game.yourColor === "b" ? "black" : "white";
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
              رنگ شما: {colorLabel(game.yourColor)}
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

        <div className="overflow-hidden border border-[var(--line)] bg-[rgba(10,16,12,0.65)] p-2 shadow-[0_30px_80px_rgba(0,0,0,0.4)] sm:p-3">
          <Chessboard
            options={{
              position: game.fen,
              boardOrientation: orientation,
              onPieceDrop,
              allowDragging: canMove(),
              animationDurationInMs: 180,
              boardStyle: {
                borderRadius: "2px",
                boxShadow: "inset 0 0 0 1px rgba(212,175,106,0.2)",
              },
              lightSquareStyle: { backgroundColor: "#e8d5b0" },
              darkSquareStyle: { backgroundColor: "#4a6b4f" },
              squareStyles: optionSquares,
            }}
          />
        </div>

        {error ? (
          <p className="mt-3 text-sm text-[#e8a0a0]" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      <aside className="w-full flex-1 border border-[var(--line)] bg-[rgba(18,28,22,0.72)] p-5 backdrop-blur-sm lg:max-w-sm lg:sticky lg:top-8">
        <h2 className="font-[family-name:var(--font-display)] text-xl text-[var(--gold)]">
          اطلاعات بازی
        </h2>

        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2">
            <dt className="text-[var(--muted)]">وضعیت</dt>
            <dd>{statusText}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2">
            <dt className="text-[var(--muted)]">بازیکن سفید</dt>
            <dd>{game.whitePlayerId ? "حاضر" : "خالی"}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-[var(--line)] pb-2">
            <dt className="text-[var(--muted)]">بازیکن سیاه</dt>
            <dd>{game.blackPlayerId ? "حاضر" : "خالی"}</dd>
          </div>
        </dl>

        <div className="mt-6">
          <h3 className="mb-3 text-sm text-[var(--muted)]">تاریخچه حرکات</h3>
          <div className="max-h-64 overflow-y-auto border border-[var(--line)] bg-[rgba(0,0,0,0.2)] p-3 font-mono text-sm leading-7">
            {pairs.length === 0 ? (
              <p className="text-[var(--muted)]">هنوز حرکتی ثبت نشده است.</p>
            ) : (
              pairs.map((pair) => (
                <div key={pair.n} className="grid grid-cols-[2rem_1fr_1fr] gap-2">
                  <span className="text-[var(--muted)]">{pair.n}.</span>
                  <span>{pair.white}</span>
                  <span>{pair.black || ""}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          {game.yourColor && game.status === "playing" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void postAction({ action: "resign" })}
              className="border border-[var(--line)] px-4 py-2.5 text-sm transition hover:border-[#e8a0a0] hover:text-[#e8a0a0] disabled:opacity-50"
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
            onClick={() => void handleLogout()}
            className="border border-[var(--line)] px-4 py-2.5 text-sm text-[var(--muted)] transition hover:border-[var(--gold)] hover:text-[var(--cream)]"
          >
            خروج
          </button>
        </div>

        <p className="mt-6 text-xs leading-6 text-[var(--muted)]">
          قواعد کامل شطرنج کلاسیک فعال است: قلعه، آن‌پاسان، ترفیع، کیش، مات، پات
          و تساوی.
        </p>
      </aside>

      {pendingPromotion ? (
        <PromotionDialog
          color={game.yourColor === "b" ? "b" : "w"}
          onSelect={(piece) => void handlePromotion(piece)}
          onCancel={() => setPendingPromotion(null)}
        />
      ) : null}
    </div>
  );
}
