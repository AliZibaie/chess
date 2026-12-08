export type PlayerColor = "w" | "b";

export type GameStatus =
  | "waiting"
  | "playing"
  | "checkmate"
  | "stalemate"
  | "draw"
  | "resign";

export type LastMove = {
  from: string;
  to: string;
  san: string;
};

export type GameState = {
  fen: string;
  whitePlayerId: string | null;
  blackPlayerId: string | null;
  status: GameStatus;
  winner: PlayerColor | "draw" | null;
  lastMove: LastMove | null;
  moveHistory: string[];
  updatedAt: number;
  version: number;
};

export type PublicGameState = GameState & {
  yourColor: PlayerColor | null;
  turn: PlayerColor;
  inCheck: boolean;
  playersReady: boolean;
};

export type SessionPayload = {
  playerId: string;
  authenticated: true;
};
