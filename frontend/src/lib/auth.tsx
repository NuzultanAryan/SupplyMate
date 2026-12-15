"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiError, Me, tokenStore, TokenOut } from "./api";

type AuthState = {
  me: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (b: Record<string, string>) => Promise<void>;
  logout: () => void;
};
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tokenStore.get()) { setLoading(false); return; }
    api<Me>("/api/auth/me")
      .then(setMe)
      .catch((e) => { if (e instanceof ApiError && e.status === 401) tokenStore.clear(); })
      .finally(() => setLoading(false));
  }, []);

  const accept = (t: TokenOut) => { tokenStore.set(t.access_token); setMe(t.me); };
  const login = useCallback(async (email: string, password: string) =>
    accept(await api<TokenOut>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) })), []);
  const register = useCallback(async (b: Record<string, string>) =>
    accept(await api<TokenOut>("/api/auth/register", { method: "POST", body: JSON.stringify(b) })), []);
  const logout = useCallback(() => { tokenStore.clear(); setMe(null); }, []);

  return <Ctx.Provider value={{ me, loading, login, register, logout }}>{children}</Ctx.Provider>;
}
export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth harus di dalam AuthProvider");
  return c;
};
