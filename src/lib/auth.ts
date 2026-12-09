import { SignJWT, jwtVerify } from "jose";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { RoomSessionPayload, RoomState } from "./types";

export const SESSION_COOKIE = "chess_room_session";

function getSecretString(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.CHESS_PASSWORD ||
    "default-chess-session-secret-change-me"
  );
}

function getSecretBytes() {
  return new TextEncoder().encode(getSecretString());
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
    .sign(getSecretBytes());
}

export async function verifyRoomSessionToken(
  token: string,
): Promise<RoomSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretBytes());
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

export async function readRoomSession(
  request?: Request,
): Promise<RoomSessionPayload | null> {
  const authHeader = request?.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const parsed = await verifyRoomSessionToken(token);
      if (parsed) return parsed;
    }
  }

  const jar = await cookies();
  const cookieToken = jar.get(SESSION_COOKIE)?.value;
  if (!cookieToken) return null;
  return verifyRoomSessionToken(cookieToken);
}

export function signStateToken(room: RoomState): string {
  const payload = Buffer.from(JSON.stringify(room), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", getSecretString())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyStateToken(token: string): RoomState | null {
  try {
    const dot = token.indexOf(".");
    if (dot <= 0) return null;
    const payload = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expected = createHmac("sha256", getSecretString())
      .update(payload)
      .digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as RoomState;
    if (
      typeof parsed.code === "string" &&
      typeof parsed.fen === "string" &&
      typeof parsed.version === "number"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
