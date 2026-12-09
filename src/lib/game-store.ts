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
const ROOM_TTL_SECONDS = 60 * 60 * 12;
const ROOM_TTL_MS = ROOM_TTL_SECONDS * 1000;
const STORE_FILE = path.join(os.tmpdir(), "chess-rooms-v1.json");

type StoreHolder = {
  rooms: Map<string, RoomState>;
  closedAt: Map<string, number>;
  lastLoadedMtime: number;
};

type ChessGlobal = typeof globalThis & {
  __chessRoomsHolder?: StoreHolder;
};

type RedisConfig = {
  url: string;
  token: string;
};

function getRedisConfig(): RedisConfig | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    return { url: url.replace(/\/$/, ""), token };
  }
  return null;
}

async function redisCommand<T>(
  cfg: RedisConfig,
  command: Array<string | number>,
): Promise<T | null> {
  const response = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { result?: T };
  return data.result ?? null;
}

function getHolder(): StoreHolder {
  const g = globalThis as ChessGlobal;
  if (!g.__chessRoomsHolder) {
    g.__chessRoomsHolder = {
      rooms: new Map<string, RoomState>(),
      closedAt: new Map<string, number>(),
      lastLoadedMtime: 0,
    };
  }
  if (!g.__chessRoomsHolder.closedAt) {
    g.__chessRoomsHolder.closedAt = new Map<string, number>();
  }
  return g.__chessRoomsHolder;
}

function normalizeKey(code: string): string {
  return code.trim().toLowerCase();
}

function redisKey(key: string): string {
  return `chess:room:${key}`;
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
    for (const [k, v] of Object.entries(parsed)) {
      const existing = holder.rooms.get(k);
      if (!existing || v.version > existing.version) {
        holder.rooms.set(k, v);
      }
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
        // ignore cleanup error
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

async function readRoom(key: string): Promise<RoomState | null> {
  const redis = getRedisConfig();
  if (redis) {
    const raw = await redisCommand<string>(redis, ["GET", redisKey(key)]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as RoomState;
    } catch {
      return null;
    }
  }

  const holder = getHolder();
  syncFromDisk(holder);
  if (cleanupExpired(holder)) {
    persistToDisk(holder);
  }
  return holder.rooms.get(key) ?? null;
}

async function writeRoom(key: string, room: RoomState): Promise<void> {
  const redis = getRedisConfig();
  if (redis) {
    await redisCommand(redis, [
      "SET",
      redisKey(key),
      JSON.stringify(room),
      "EX",
      ROOM_TTL_SECONDS,
    ]);
    return;
  }

  const holder = getHolder();
  syncFromDisk(holder);
  holder.rooms.set(key, room);
  persistToDisk(holder);
}

async function deleteRoom(key: string): Promise<void> {
  const redis = getRedisConfig();
  if (redis) {
    await redisCommand(redis, ["DEL", redisKey(key)]);
    return;
  }

  const holder = getHolder();
  syncFromDisk(holder);
  holder.rooms.delete(key);
  persistToDisk(holder);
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

export function toPublicGame(
  state: RoomState,
  playerId: string,
): PublicGameState {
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

export async function restoreRoomIfNewer(
  candidate: RoomState | null,
  expectedCode?: string,
): Promise<RoomState | null> {
  if (!candidate) return null;
  const key = normalizeKey(candidate.code);
  if (expectedCode && normalizeKey(expectedCode) !== key) {
    return null;
  }
  const closedCreatedAt = getHolder().closedAt.get(key);
  if (closedCreatedAt && candidate.createdAt <= closedCreatedAt) {
    throw new Error("ROOM_CLOSED");
  }
  const existing = await readRoom(key);
  if (!existing || candidate.version > existing.version) {
    await writeRoom(key, candidate);
    return candidate;
  }
  return existing;
}

export async function createRoom(
  rawCode: string,
  playerId: string,
): Promise<{ room: RoomState; game: PublicGameState }> {
  const { key, display } = validateCode(rawCode);
  const existing = await readRoom(key);

  if (existing) {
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

  await writeRoom(key, room);
  return { room, game: toPublicGame(room, playerId) };
}

export async function joinRoom(
  rawCode: string,
  playerId: string,
): Promise<{ room: RoomState; game: PublicGameState }> {
  const { key } = validateCode(rawCode);
  const existing = await readRoom(key);

  if (!existing) {
    throw new Error("ROOM_NOT_FOUND");
  }

  if (existing.whitePlayerId === playerId || existing.blackPlayerId === playerId) {
    return { room: existing, game: toPublicGame(existing, playerId) };
  }

  const updated: RoomState = { ...existing };

  if (!updated.whitePlayerId) {
    updated.whitePlayerId = playerId;
  } else if (!updated.blackPlayerId) {
    updated.blackPlayerId = playerId;
  } else {
    throw new Error("ROOM_FULL");
  }

  if (
    updated.whitePlayerId &&
    updated.blackPlayerId &&
    updated.status === "waiting"
  ) {
    updated.status = "playing";
  }

  updated.updatedAt = Date.now();
  updated.version += 1;

  await writeRoom(key, updated);
  return { room: updated, game: toPublicGame(updated, playerId) };
}

export async function getRoomForPlayer(
  rawCode: string,
  playerId: string,
  fallback?: RoomState | null,
): Promise<{ room: RoomState; game: PublicGameState }> {
  const key = normalizeKey(rawCode);
  await restoreRoomIfNewer(fallback ?? null, rawCode);
  const room = await readRoom(key);
  if (!room) {
    throw new Error("ROOM_NOT_FOUND");
  }
  return { room, game: toPublicGame(room, playerId) };
}

export async function makeMove(
  rawCode: string,
  playerId: string,
  from: string,
  to: string,
  promotion?: "q" | "r" | "b" | "n",
  fallback?: RoomState | null,
): Promise<{ room: RoomState; game: PublicGameState }> {
  const key = normalizeKey(rawCode);
  await restoreRoomIfNewer(fallback ?? null, rawCode);
  const state = await readRoom(key);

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

  await writeRoom(key, next);
  return { room: next, game: toPublicGame(next, playerId) };
}

export async function resignRoom(
  rawCode: string,
  playerId: string,
  fallback?: RoomState | null,
): Promise<{ room: RoomState; game: PublicGameState }> {
  const key = normalizeKey(rawCode);
  await restoreRoomIfNewer(fallback ?? null, rawCode);
  const state = await readRoom(key);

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

  await writeRoom(key, next);
  return { room: next, game: toPublicGame(next, playerId) };
}

export async function resetRoom(
  rawCode: string,
  playerId: string,
  fallback?: RoomState | null,
): Promise<{ room: RoomState; game: PublicGameState }> {
  const key = normalizeKey(rawCode);
  await restoreRoomIfNewer(fallback ?? null, rawCode);
  const prev = await readRoom(key);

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

  await writeRoom(key, next);
  return { room: next, game: toPublicGame(next, playerId) };
}

export async function leaveRoom(
  rawCode: string,
  _playerId: string,
): Promise<void> {
  const key = normalizeKey(rawCode);
  const room = await readRoom(key);
  getHolder().closedAt.set(key, room ? room.createdAt : Date.now());
  await deleteRoom(key);
}
