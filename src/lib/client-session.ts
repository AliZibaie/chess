import type { BotLevel, LastMove, PlayerColor } from "./types";

const ONLINE_KEY = "chess_online_session_v1";
const BOT_KEY = "chess_bot_session_v1";

export type OnlineSessionData = {
  sessionToken: string;
  stateToken: string;
};

export type BotSessionData = {
  level: BotLevel;
  playerColor: PlayerColor;
  fen: string;
  lastMove: LastMove | null;
  moveHistory: string[];
};

export function saveOnlineSession(data: OnlineSessionData) {
  try {
    window.sessionStorage.setItem(ONLINE_KEY, JSON.stringify(data));
  } catch {
    return;
  }
}

export function loadOnlineSession(): OnlineSessionData | null {
  try {
    const raw = window.sessionStorage.getItem(ONLINE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnlineSessionData>;
    if (typeof parsed.sessionToken === "string") {
      return {
        sessionToken: parsed.sessionToken,
        stateToken:
          typeof parsed.stateToken === "string" ? parsed.stateToken : "",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearOnlineSession() {
  try {
    window.sessionStorage.removeItem(ONLINE_KEY);
  } catch {
    return;
  }
}

export function saveBotSession(data: BotSessionData) {
  try {
    window.sessionStorage.setItem(BOT_KEY, JSON.stringify(data));
  } catch {
    return;
  }
}

export function loadBotSession(): BotSessionData | null {
  try {
    const raw = window.sessionStorage.getItem(BOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BotSessionData>;
    if (
      (parsed.level === 1 ||
        parsed.level === 2 ||
        parsed.level === 3 ||
        parsed.level === 4) &&
      (parsed.playerColor === "w" || parsed.playerColor === "b") &&
      typeof parsed.fen === "string" &&
      Array.isArray(parsed.moveHistory)
    ) {
      return {
        level: parsed.level,
        playerColor: parsed.playerColor,
        fen: parsed.fen,
        lastMove: parsed.lastMove ?? null,
        moveHistory: parsed.moveHistory,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearBotSession() {
  try {
    window.sessionStorage.removeItem(BOT_KEY);
  } catch {
    return;
  }
}
