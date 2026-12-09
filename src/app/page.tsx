"use client";

import { useCallback, useEffect, useState } from "react";
import type { BotLevel, PlayerColor, PublicGameState } from "@/lib/types";
import { Lobby } from "@/components/Lobby";
import { ChessGame } from "@/components/ChessGame";
import { BotGame } from "@/components/BotGame";

type Mode =
  | { kind: "loading" }
  | { kind: "lobby" }
  | { kind: "online"; initialGame: PublicGameState | null }
  | { kind: "bot"; level: BotLevel; color: PlayerColor };

export default function Home() {
  const [mode, setMode] = useState<Mode>({ kind: "loading" });

  const checkExistingRoom = useCallback(async () => {
    try {
      const response = await fetch("/api/rooms/session");
      if (response.ok) {
        const data = (await response.json()) as {
          active?: boolean;
          game?: PublicGameState;
        };
        if (data.active && data.game) {
          setMode({ kind: "online", initialGame: data.game });
          return;
        }
      }
    } catch {
      // ignore network check failure and show lobby
    }
    setMode({ kind: "lobby" });
  }, []);

  useEffect(() => {
    void checkExistingRoom();
  }, [checkExistingRoom]);

  if (mode.kind === "loading") {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center text-[var(--muted)]">
        در حال آماده‌سازی...
      </div>
    );
  }

  if (mode.kind === "online") {
    return (
      <ChessGame
        initialGame={mode.initialGame}
        onExit={() => setMode({ kind: "lobby" })}
      />
    );
  }

  if (mode.kind === "bot") {
    return (
      <BotGame
        initialLevel={mode.level}
        initialColor={mode.color}
        onExit={() => setMode({ kind: "lobby" })}
      />
    );
  }

  return (
    <Lobby
      onStartBot={(level, color) => setMode({ kind: "bot", level, color })}
      onEnterRoom={(game) => setMode({ kind: "online", initialGame: game })}
    />
  );
}
