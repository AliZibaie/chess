import { Chess } from "chess.js";
import type {
  GameState,
  GameStatus,
  LastMove,
  PlayerColor,
  PublicGameState,
} from "./types";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

type ChessGlobal = typeof globalThis & {
  __chessGameStore?: GameState;
};

function chessGlobal(): ChessGlobal {
  return globalThis as ChessGlobal;
}

function createInitialState(): GameState {
  return {
    fen: START_FEN,
    whitePlayerId: null,
    blackPlayerId: null,
    status: "waiting",
    winner: null,
    lastMove: null,
    moveHistory: [],
    updatedAt: Date.now(),
    version: 1,
  };
}

function getStore(): GameState {
  const g = chessGlobal();
  if (!g.__chessGameStore) {
    g.__chessGameStore = createInitialState();
  }
  return g.__chessGameStore;
}

function saveStore(state: GameState) {
  chessGlobal().__chessGameStore = {
    ...state,
    updatedAt: Date.now(),
    version: state.version + 1,
  };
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

function toPublic(state: GameState, playerId: string): PublicGameState {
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

export function getGameForPlayer(playerId: string): PublicGameState {
  return toPublic(getStore(), playerId);
}

export function claimSeat(playerId: string): PublicGameState {
  const state = { ...getStore() };

  if (state.whitePlayerId === playerId || state.blackPlayerId === playerId) {
    return toPublic(state, playerId);
  }

  if (!state.whitePlayerId) {
    state.whitePlayerId = playerId;
  } else if (!state.blackPlayerId) {
    state.blackPlayerId = playerId;
  }

  if (state.whitePlayerId && state.blackPlayerId && state.status === "waiting") {
    state.status = "playing";
  }

  saveStore(state);
  return toPublic(getStore(), playerId);
}

export function makeMove(
  playerId: string,
  from: string,
  to: string,
  promotion?: "q" | "r" | "b" | "n",
): PublicGameState {
  const state = { ...getStore() };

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

  saveStore({
    ...state,
    fen: chess.fen(),
    status: derived.status,
    winner: derived.winner,
    lastMove,
    moveHistory: [...state.moveHistory, result.san],
  });

  return toPublic(getStore(), playerId);
}

export function resign(playerId: string): PublicGameState {
  const state = { ...getStore() };
  const playerColor: PlayerColor | null =
    state.whitePlayerId === playerId
      ? "w"
      : state.blackPlayerId === playerId
        ? "b"
        : null;

  if (!playerColor || state.status !== "playing") {
    throw new Error("CANNOT_RESIGN");
  }

  saveStore({
    ...state,
    status: "resign",
    winner: playerColor === "w" ? "b" : "w",
  });

  return toPublic(getStore(), playerId);
}

export function resetGame(playerId: string): PublicGameState {
  const prev = getStore();
  if (prev.whitePlayerId !== playerId && prev.blackPlayerId !== playerId) {
    throw new Error("FORBIDDEN");
  }

  saveStore({
    ...createInitialState(),
    whitePlayerId: prev.whitePlayerId,
    blackPlayerId: prev.blackPlayerId,
    status:
      prev.whitePlayerId && prev.blackPlayerId ? "playing" : "waiting",
  });

  return toPublic(getStore(), playerId);
}
