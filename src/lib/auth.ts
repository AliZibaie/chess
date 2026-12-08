import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { timingSafeEqual } from "crypto";
import type { SessionPayload } from "./types";

export const SESSION_COOKIE = "chess_session";

function getSecret() {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.CHESS_PASSWORD ||
    "dev-chess-secret-change-me";
  return new TextEncoder().encode(secret);
}

export function verifyPassword(input: string): boolean {
  const expected = process.env.CHESS_PASSWORD?.trim();
  if (!expected) {
    throw new Error("CHESS_PASSWORD is not set");
  }

  const a = Buffer.from(input.trim(), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export async function createSessionToken(playerId: string): Promise<string> {
  return new SignJWT({ playerId, authenticated: true } satisfies SessionPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret());
}

export async function readSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (
      typeof payload.playerId === "string" &&
      payload.authenticated === true
    ) {
      return {
        playerId: payload.playerId,
        authenticated: true,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<SessionPayload> {
  const session = await readSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}
