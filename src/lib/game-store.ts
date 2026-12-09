import fs from "fs";
import os from "os";
import path from "path";
import { Chess } from "chess.js";
import type {
  GameStatus,
  LastMove,
  PlayerColor,
  PublicGameState,
  RoomState,
} from "./types";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const ROOM_TTL_MS = 1000 * 60 * 60 * 12;
const STORE_FILE = path.join(os.tmpdir(), "chess-rooms-v1.json");

type StoreHolder = {
  rooms: Map<string, RoomState>;
  lastLoadedMtime: number;
};

type ChessGlobal = typeof globalThis & {
  __chessRoomsHolder?: StoreHolder;
};

function getHolder(): StoreHolder {
  const g = globalThis as ChessGlobal;
  if (!g.__chessRoomsHolder) {
    g.__chessRoomsHolder = {
      rooms: new Map<string, RoomState>(),
      lastLoadedMtime: 0,
    };
  }
  return g.__chessRoomsHolder;
}

function normalizeKey(code: string): string {
  return code.trim().toLowerCase();
}

function validateCode(rawCode: string): { key: string; display: string } {
  const display = rawCode.trim();
  if (display.length < 2) {
    throw new Error("CODE_TOO_SHORT");
  }
  if (display.length > 40) {
    throw new Error("CODE_TOO_LONG");
  }
  return { key: normalizeKey(display), display };
}

function syncFromDisk(holder: StoreHolder) {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const stat = fs.statSync(STORE_FILE);
    if (stat.mtimeMs <= holder.lastLoadedMtime) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw) as Record<string, RoomState>;
    holder.rooms.clear();
    for (const [k, v] of Object.entries(parsed)) {
      holder.rooms.set(k, v);
    }
    holder.lastLoadedMtime = stat.mtimeMs;
  } catch {
    return;
  }
}

function persistToDisk(holder: StoreHolder) {
  try {
    const obj: Record<string, RoomState> = {};
    for (const [k, v] of holder.rooms.entries()) {
      obj[k] = v;
    }
    const payload = JSON.stringify(obj);
    const tmpFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, payload, "utf8");
    try {
      fs.renameSync(tmpFile, STORE_FILE);
    } catch {
      fs.writeFileSync(STORE_FILE, payload, "utf8");
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore cleanup failure
      }
    }
    const stat = fs.statSync(STORE_FILE);
    holder.lastLoadedMtime = stat.mtimeMs;
  } catch {
    return;
  }
}

function cleanupExpired(holder: StoreHolder): boolean {
  const now = Date.now();
  let removed = false;
  for (const [key, room] of holder.rooms.entries()) {
    if (now - room.updatedAt > ROOM_TTL_MS) {
      holder.rooms.delete(key);
      removed = true;
    }
  }
  return removed;
}

function loadRooms(): StoreHolder {
  const holder = getHolder();
  syncFromDisk(holder);
  if (cleanupExpired(holder)) {
    persistToDisk(holder);
  }
  return holder;
}

function deriveStatus(chess: Chess): {
  status: GameStatus;
  winner: PlayerColor | "draw" | null;
} {
  if (chess.isCheckmate()) {
    return {
      status: "checkmate",
      winner: chess.turn() === "w" ? "b" : "w",
    };
  }
  if (chess.isStalemate()) {
    return { status: "stalemate", winner: "draw" };
  }
  if (
    chess.isThreefoldRepetition() ||
    chess.isInsufficientMaterial() ||
    chess.isDraw()
  ) {
    return { status: "draw", winner: "draw" };
  }
  return { status: "playing", winner: null };
}

function toPublic(state: RoomState, playerId: string): PublicGameState {
  const chess = new Chess(state.fen);
  let yourColor: PlayerColor | null = null;
  if (state.whitePlayerId === playerId) yourColor = "w";
  if (state.blackPlayerId === playerId) yourColor = "b";

  return {
    ...state,
    yourColor,
    turn: chess.turn(),
    inCheck: chess.inCheck(),
    playersReady: Boolean(state.whitePlayerId && state.blackPlayerId),
  };
}

export function createRoom(rawCode: string, playerId: string): PublicGameState {
  const { key, display } = validateCode(rawCode);
  const holder = loadRooms();

  if (holder.rooms.has(key)) {
    throw new Error("ROOM_ALREADY_EXISTS");
  }

  const now = Date.now();
  const room: RoomState = {
    code: display,
    fen: START_FEN,
    whitePlayerId: playerId,
    blackPlayerId: null,
    status: "waiting",
    winner: null,
    lastMove: null,
    moveHistory: [],
    createdAt: now,
    updatedAt: now,
    version: 1,
  };

  holder.rooms.set(key, room);
  persistToDisk(holder);
  return toPublic(room, playerId);
}

export function joinRoom(rawCode: string, playerId: string): PublicGameState {
  const { key } = validateCode(rawCode);
  const holder = loadRooms();
  const existing = holder.rooms.get(key);

  if (!existing) {
    throw new Error("ROOM_NOT_FOUND");
  }

  if (existing.whitePlayerId === playerId || existing.blackPlayerId === playerId) {
    return toPublic(existing, playerId);
  }

  const updated: RoomState = { ...existing };

  if (!updated.whitePlayerId) {
    updated.whitePlayerId = playerId;
  } else if (!updated.blackPlayerId) {
    updated.blackPlayerId = playerId;
  } else {
    throw new Error("ROOM_FULL");
  }

  if (updated.whitePlayerId && updated.blackPlayerId && updated.status === "waiting") {
    updated.status = "playing";
  }

  updated.updatedAt = Date.now();
  updated.version += 1;

  holder.rooms.set(key, updated);
  persistToDisk(holder);
  return toPublic(updated, playerId);
}

export function getRoomForPlayer(
  rawCode: string,
  playerId: string,
): PublicGameState {
  const key = normalizeKey(rawCode);
  const holder = loadRooms();
  const room = holder.rooms.get(key);
  if (!room) {
    throw new Error("ROOM_NOT_FOUND");
  }
  return toPublic(room, playerId);
}

export function makeMove(
  rawCode: string,
  playerId: string,
  from: string,
  to: string,
  promotion?: "q" | "r" | "b" | "n",
): PublicGameState {
  const key = normalizeKey(rawCode);
  const holder = loadRooms();
  const state = holder.rooms.get(key);

  if (!state) {
    throw new Error("ROOM_NOT_FOUND");
  }

  if (!state.whitePlayerId || !state.blackPlayerId) {
    throw new Error("WAITING_FOR_OPPONENT");
  }

  if (state.status !== "playing") {
    throw new Error("GAME_OVER");
  }

  const chess = new Chess(state.fen);
  const expectedColor: PlayerColor = chess.turn();
  const playerColor: PlayerColor | null =
    state.whitePlayerId === playerId
      ? "w"
      : state.blackPlayerId === playerId
        ? "b"
        : null;

  if (!playerColor) {
    throw new Error("SPECTATOR");
  }
  if (playerColor !== expectedColor) {
    throw new Error("NOT_YOUR_TURN");
  }

  const result = chess.move({
    from,
    to,
    promotion: promotion ?? "q",
  });

  if (!result) {
    throw new Error("ILLEGAL_MOVE");
  }

  const derived = deriveStatus(chess);
  const lastMove: LastMove = {
    from: result.from,
    to: result.to,
    san: result.san,
  };

  const next: RoomState = {
    ...state,
    fen: chess.fen(),
    status: derived.status,
    winner: derived.winner,
    lastMove,
    moveHistory: [...state.moveHistory, result.san],
    updatedAt: Date.now(),
    version: state.version + 1,
  };

  holder.rooms.set(key, next);
  persistToDisk(holder);
  return toPublic(next, playerId);
}

export function resignRoom(rawCode: string, playerId: string): PublicGameState {
  const key = normalizeKey(rawCode);
  const holder = loadRooms();
  const state = holder.rooms.get(key);

  if (!state) {
    throw new Error("ROOM_NOT_FOUND");
  }

  const playerColor: PlayerColor | null =
    state.whitePlayerId === playerId
      ? "w"
      : state.blackPlayerId === playerId
        ? "b"
        : null;

  if (!playerColor || state.status !== "playing") {
    throw new Error("CANNOT_RESIGN");
  }

  const next: RoomState = {
    ...state,
    status: "resign",
    winner: playerColor === "w" ? "b" : "w",
    updatedAt: Date.now(),
    version: state.version + 1,
  };

  holder.rooms.set(key, next);
  persistToDisk(holder);
  return toPublic(next, playerId);
}

export function resetRoom(rawCode: string, playerId: string): PublicGameState {
  const key = normalizeKey(rawCode);
  const holder = loadRooms();
  const prev = holder.rooms.get(key);

  if (!prev) {
    throw new Error("ROOM_NOT_FOUND");
  }

  if (prev.whitePlayerId !== playerId && prev.blackPlayerId !== playerId) {
    throw new Error("FORBIDDEN");
  }

  const next: RoomState = {
    ...prev,
    fen: START_FEN,
    status: prev.whitePlayerId && prev.blackPlayerId ? "playing" : "waiting",
    winner: null,
    lastMove: null,
    moveHistory: [],
    updatedAt: Date.now(),
    version: prev.version + 1,
  };

  holder.rooms.set(key, next);
  persistToDisk(holder);
  return toPublic(next, playerId);
}

export function leaveRoom(rawCode: string, playerId: string): void {
  const key = normalizeKey(rawCode);
  const holder = loadRooms();
  const room = holder.rooms.get(key);
  if (!room) return;

  const next: RoomState = { ...room };
  if (next.whitePlayerId === playerId) next.whitePlayerId = null;
  if (next.blackPlayerId === playerId) next.blackPlayerId = null;

  if (!next.whitePlayerId && !next.blackPlayerId) {
    holder.rooms.delete(key);
  } else {
    next.updatedAt = Date.now();
    next.version += 1;
    holder.rooms.set(key, next);
  }

  persistToDisk(holder);
}
