import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  SESSION_COOKIE,
  createRoomSessionToken,
  readRoomSession,
  signStateToken,
  verifyStateToken,
} from "@/lib/auth";
import {
  createRoom,
  getRoomForPlayer,
  joinRoom,
  leaveRoom,
  makeMove,
  resetRoom,
  resignRoom,
} from "@/lib/game-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function attachSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

function mapError(error: unknown) {
  const message = error instanceof Error ? error.message : "ERROR";
  const map: Record<string, { status: number; error: string }> = {
    ROOM_ALREADY_EXISTS: {
      status: 409,
      error: "این رمز قبلاً انتخاب شده است. رمز دیگری وارد کنید.",
    },
    CODE_TOO_SHORT: {
      status: 400,
      error: "رمز اتاق باید حداقل ۲ کاراکتر باشد.",
    },
    CODE_TOO_LONG: {
      status: 400,
      error: "رمز اتاق نباید بیشتر از ۴۰ کاراکتر باشد.",
    },
    ROOM_NOT_FOUND: {
      status: 404,
      error: "اتاقی با این رمز پیدا نشد.",
    },
    ROOM_CLOSED: {
      status: 410,
      error: "این اتاق بسته شده است.",
    },
    ROOM_FULL: {
      status: 409,
      error: "ظرفیت این اتاق تکمیل است.",
    },
    WAITING_FOR_OPPONENT: {
      status: 409,
      error: "منتظر ورود حریف باشید.",
    },
    GAME_OVER: { status: 409, error: "بازی تمام شده است." },
    SPECTATOR: { status: 403, error: "شما بازیکن این میز نیستید." },
    NOT_YOUR_TURN: { status: 409, error: "نوبت شما نیست." },
    ILLEGAL_MOVE: { status: 400, error: "حرکت غیرقانونی است." },
    CANNOT_RESIGN: { status: 409, error: "امکان تسلیم نیست." },
    FORBIDDEN: { status: 403, error: "اجازه ندارید." },
  };

  return map[message] ?? { status: 500, error: "خطای سرور" };
}

export async function GET(request: Request) {
  const session = await readRoomSession(request);
  if (!session) {
    return jsonResponse({ active: false }, 401);
  }

  try {
    const { room, game } = await getRoomForPlayer(
      session.roomCode,
      session.playerId,
    );
    return jsonResponse({
      active: true,
      game,
      stateToken: signStateToken(room),
    });
  } catch {
    return jsonResponse({ active: false, error: "اتاق پیدا نشد." }, 404);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: string;
      code?: string;
      from?: string;
      to?: string;
      promotion?: "q" | "r" | "b" | "n";
      stateToken?: string;
    };

    if (body.action === "create") {
      const playerId = randomUUID();
      const { room, game } = await createRoom(body.code ?? "", playerId);
      const sessionToken = await createRoomSessionToken(playerId, room.code);
      const response = jsonResponse({
        ok: true,
        game,
        sessionToken,
        stateToken: signStateToken(room),
      });
      attachSessionCookie(response, sessionToken);
      return response;
    }

    if (body.action === "join") {
      const playerId = randomUUID();
      const { room, game } = await joinRoom(body.code ?? "", playerId);
      const sessionToken = await createRoomSessionToken(playerId, room.code);
      const response = jsonResponse({
        ok: true,
        game,
        sessionToken,
        stateToken: signStateToken(room),
      });
      attachSessionCookie(response, sessionToken);
      return response;
    }

    const session = await readRoomSession(request);
    if (!session) {
      return jsonResponse({ error: "نشست شما منقضی شده است." }, 401);
    }

    const fallback = body.stateToken
      ? verifyStateToken(body.stateToken)
      : null;

    switch (body.action) {
      case "sync": {
        const { room, game } = await getRoomForPlayer(
          session.roomCode,
          session.playerId,
          fallback,
        );
        return jsonResponse({
          ok: true,
          game,
          stateToken: signStateToken(room),
        });
      }
      case "move": {
        if (!body.from || !body.to) {
          return jsonResponse({ error: "حرکت ناقص است." }, 400);
        }
        const { room, game } = await makeMove(
          session.roomCode,
          session.playerId,
          body.from,
          body.to,
          body.promotion,
          fallback,
        );
        return jsonResponse({
          ok: true,
          game,
          stateToken: signStateToken(room),
        });
      }
      case "resign": {
        const { room, game } = await resignRoom(
          session.roomCode,
          session.playerId,
          fallback,
        );
        return jsonResponse({
          ok: true,
          game,
          stateToken: signStateToken(room),
        });
      }
      case "reset": {
        const { room, game } = await resetRoom(
          session.roomCode,
          session.playerId,
          fallback,
        );
        return jsonResponse({
          ok: true,
          game,
          stateToken: signStateToken(room),
        });
      }
      case "leave": {
        await leaveRoom(session.roomCode, session.playerId);
        const response = jsonResponse({ ok: true });
        response.cookies.set(SESSION_COOKIE, "", {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 0,
        });
        return response;
      }
      default:
        return jsonResponse({ error: "اکشن نامعتبر" }, 400);
    }
  } catch (error) {
    const mapped = mapError(error);
    return jsonResponse({ error: mapped.error }, mapped.status);
  }
}
