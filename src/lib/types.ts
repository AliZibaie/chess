export type PlayerColor = "w" | "b";

export type BotLevel = 1 | 2 | 3 | 4;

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

export type RoomState = {
  code: string;
  fen: string;
  whitePlayerId: string | null;
  blackPlayerId: string | null;
  status: GameStatus;
  winner: PlayerColor | "draw" | null;
  lastMove: LastMove | null;
  moveHistory: string[];
  createdAt: number;
  updatedAt: number;
  version: number;
};

export type PublicGameState = RoomState & {
  yourColor: PlayerColor | null;
  turn: PlayerColor;
  inCheck: boolean;
  playersReady: boolean;
};

export type RoomSessionPayload = {
  playerId: string;
  roomCode: string;
};
