"use client";

import dynamic from "next/dynamic";
import { CSSProperties, useEffect, useMemo, useState } from "react";
import { Chess, Square } from "chess.js";
import type { LastMove, PlayerColor } from "@/lib/types";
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
  fen: string;
  orientation: "white" | "black";
  playerColor: PlayerColor | null;
  canMove: boolean;
  lastMove: LastMove | null;
  inCheck: boolean;
  onMove: (
    from: Square,
    to: Square,
    promotion?: "q" | "r" | "b" | "n",
  ) => void | Promise<void>;
};

export function InteractiveBoard({
  fen,
  orientation,
  playerColor,
  canMove,
  lastMove,
  inCheck,
  onMove,
}: Props) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion | null>(null);

  useEffect(() => {
    setSelectedSquare(null);
  }, [fen]);

  const chess = useMemo(() => new Chess(fen), [fen]);

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSquare || !canMove) return [];
    return chess.moves({ square: selectedSquare, verbose: true });
  }, [chess, selectedSquare, canMove]);

  const checkedKingSquare = useMemo<Square | null>(() => {
    if (!inCheck) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === "k" && piece.color === turn) {
          return piece.square;
        }
      }
    }
    return null;
  }, [chess, inCheck]);

  const squareStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {};

    if (lastMove) {
      styles[lastMove.from] = { background: "rgba(212, 175, 106, 0.32)" };
      styles[lastMove.to] = { background: "rgba(212, 175, 106, 0.48)" };
    }

    if (checkedKingSquare) {
      styles[checkedKingSquare] = {
        background:
          "radial-gradient(circle, rgba(220, 58, 58, 0.85) 0%, rgba(180, 32, 32, 0.45) 68%, transparent 100%)",
      };
    }

    if (selectedSquare && canMove) {
      styles[selectedSquare] = {
        background: "rgba(212, 175, 106, 0.62)",
        boxShadow: "inset 0 0 0 2px rgba(255, 232, 175, 0.85)",
      };

      for (const move of legalMovesForSelected) {
        const isCapture =
          Boolean(move.captured) || Boolean(chess.get(move.to as Square));
        if (isCapture) {
          styles[move.to] = {
            ...styles[move.to],
            background:
              "radial-gradient(circle, transparent 58%, rgba(20, 32, 26, 0.58) 60%, rgba(20, 32, 26, 0.58) 76%, transparent 78%)",
          };
        } else {
          styles[move.to] = {
            ...styles[move.to],
            background:
              "radial-gradient(circle, rgba(20, 32, 26, 0.42) 22%, transparent 25%)",
          };
        }
      }
    }

    return styles;
  }, [
    lastMove,
    checkedKingSquare,
    selectedSquare,
    canMove,
    legalMovesForSelected,
    chess,
  ]);

  function isPromotionMove(from: Square, to: Square): boolean {
    const piece = chess.get(from);
    if (!piece || piece.type !== "p") return false;
    const rank = to[1];
    return (
      (piece.color === "w" && rank === "8") ||
      (piece.color === "b" && rank === "1")
    );
  }

  function tryExecuteMove(from: Square, to: Square): boolean {
    if (!canMove) return false;
    const legal = chess
      .moves({ verbose: true })
      .some((m) => m.from === from && m.to === to);
    if (!legal) return false;

    setSelectedSquare(null);

    if (isPromotionMove(from, to)) {
      setPendingPromotion({ from, to });
      return false;
    }

    void onMove(from, to);
    return true;
  }

  function handleSquareClick({ square }: { square: string }) {
    if (!canMove || !playerColor) {
      setSelectedSquare(null);
      return;
    }

    const sq = square as Square;

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }

      const isTarget = legalMovesForSelected.some((m) => m.to === sq);
      if (isTarget) {
        tryExecuteMove(selectedSquare, sq);
        return;
      }
    }

    const piece = chess.get(sq);
    if (piece && piece.color === playerColor && piece.color === chess.turn()) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  }

  function handlePieceDrag({ square }: { square: string | null }) {
    if (!canMove || !playerColor || !square) return;
    const sq = square as Square;
    const piece = chess.get(sq);
    if (piece && piece.color === playerColor && piece.color === chess.turn()) {
      setSelectedSquare(sq);
    }
  }

  function handlePieceDrop({
    sourceSquare,
    targetSquare,
  }: {
    sourceSquare: string;
    targetSquare: string | null;
  }): boolean {
    if (!targetSquare) return false;
    return tryExecuteMove(sourceSquare as Square, targetSquare as Square);
  }

  async function handlePromotionSelect(piece: "q" | "r" | "b" | "n") {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    await onMove(from, to, piece);
  }

  return (
    <>
      <div
        dir="ltr"
        className="overflow-hidden rounded-2xl border border-[var(--line-strong)] bg-[rgba(10,16,12,0.75)] p-2.5 shadow-[0_30px_90px_rgba(0,0,0,0.48)] sm:p-3.5"
      >
        <Chessboard
          options={{
            position: fen,
            boardOrientation: orientation,
            onPieceDrop: handlePieceDrop,
            onSquareClick: handleSquareClick,
            onPieceDrag: handlePieceDrag,
            allowDragging: canMove,
            dragActivationDistance: 6,
            animationDurationInMs: 180,
            boardStyle: {
              borderRadius: "2px",
              boxShadow: "inset 0 0 0 1px rgba(212,175,106,0.2)",
            },
            lightSquareStyle: { backgroundColor: "#e8d5b0" },
            darkSquareStyle: { backgroundColor: "#4a6b4f" },
            squareStyles,
          }}
        />
      </div>

      {pendingPromotion ? (
        <PromotionDialog
          color={playerColor === "b" ? "b" : "w"}
          onSelect={(piece) => void handlePromotionSelect(piece)}
          onCancel={() => setPendingPromotion(null)}
        />
      ) : null}
    </>
  );
}
