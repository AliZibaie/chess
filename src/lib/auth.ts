import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { RoomSessionPayload } from "./types";

export const SESSION_COOKIE = "chess_room_session";

function getSecret() {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.CHESS_PASSWORD ||
    "default-chess-session-secret-change-me";
  return new TextEncoder().encode(secret);
}

export async function createRoomSessionToken(
  playerId: string,
  roomCode: string,
): Promise<string> {
  return new SignJWT({
    playerId,
    roomCode,
  } satisfies RoomSessionPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getSecret());
}

export async function readRoomSession(): Promise<RoomSessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (
      typeof payload.playerId === "string" &&
      typeof payload.roomCode === "string"
    ) {
      return {
        playerId: payload.playerId,
        roomCode: payload.roomCode,
      };
    }
    return null;
  } catch {
    return null;
  }
}
