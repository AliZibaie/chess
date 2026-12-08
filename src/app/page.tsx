"use client";

import { useCallback, useEffect, useState } from "react";
import { ChessGame } from "@/components/ChessGame";
import { PasswordGate } from "@/components/PasswordGate";

type AuthState = "loading" | "guest" | "authed";

export default function Home() {
  const [auth, setAuth] = useState<AuthState>("loading");

  const checkSession = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/session");
      setAuth(response.ok ? "authed" : "guest");
    } catch {
      setAuth("guest");
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  if (auth === "loading") {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center text-[var(--muted)]">
        در حال آماده‌سازی...
      </div>
    );
  }

  if (auth === "guest") {
    return <PasswordGate onSuccess={() => setAuth("authed")} />;
  }

  return <ChessGame onLogout={() => setAuth("guest")} />;
}
