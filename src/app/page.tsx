"use client";

import { useCallback, useEffect, useState } from "react";
import type { BotLevel, PlayerColor, PublicGameState } from "@/lib/types";
import {
  BotSessionData,
  clearOnlineSession,
  loadBotSession,
  loadOnlineSession,
  saveOnlineSession,
} from "@/lib/client-session";
import { Lobby } from "@/components/Lobby";
import { ChessGame } from "@/components/ChessGame";
import { BotGame } from "@/components/BotGame";

type Mode =
  | { kind: "loading" }
  | { kind: "lobby" }
  | {
      kind: "online";
      initialGame: PublicGameState;
      sessionToken: string;
      stateToken: string;
    }
  | {
      kind: "bot";
      level: BotLevel;
      color: PlayerColor;
      restored?: BotSessionData | null;
    };

export default function Home() {
  const [mode, setMode] = useState<Mode>({ kind: "loading" });

  const restoreSession = useCallback(async () => {
    const savedOnline = loadOnlineSession();
    if (savedOnline?.sessionToken) {
      try {
        const response = await fetch("/api/game", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${savedOnline.sessionToken}`,
          },
          body: JSON.stringify({
            action: "sync",
            stateToken: savedOnline.stateToken,
          }),
        });
        if (response.ok) {
          const data = (await response.json()) as {
            game?: PublicGameState;
            stateToken?: string;
          };
          if (data.game) {
            const nextToken = data.stateToken ?? savedOnline.stateToken;
            saveOnlineSession({
              sessionToken: savedOnline.sessionToken,
              stateToken: nextToken,
            });
            setMode({
              kind: "online",
              initialGame: data.game,
              sessionToken: savedOnline.sessionToken,
              stateToken: nextToken,
            });
            return;
          }
        } else if (response.status === 401) {
          clearOnlineSession();
        }
      } catch {
        // fall through to lobby
      }
    }

    const savedBot = loadBotSession();
    if (savedBot) {
      setMode({
        kind: "bot",
        level: savedBot.level,
        color: savedBot.playerColor,
        restored: savedBot,
      });
      return;
    }

    setMode({ kind: "lobby" });
  }, []);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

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
        sessionToken={mode.sessionToken}
        initialStateToken={mode.stateToken}
        onExit={() => setMode({ kind: "lobby" })}
      />
    );
  }

  if (mode.kind === "bot") {
    return (
      <BotGame
        initialLevel={mode.level}
        initialColor={mode.color}
        restored={mode.restored}
        onExit={() => setMode({ kind: "lobby" })}
      />
    );
  }

  return (
    <Lobby
      onStartBot={(level, color) => setMode({ kind: "bot", level, color })}
      onEnterRoom={(game, sessionToken, stateToken) =>
        setMode({
          kind: "online",
          initialGame: game,
          sessionToken,
          stateToken,
        })
      }
    />
  );
}
