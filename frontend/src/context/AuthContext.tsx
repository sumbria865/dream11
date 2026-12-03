import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  type ReactNode,
} from "react";
import * as authApi from "../services/auth";
import type { AuthUser } from "../services/auth";

type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "error";

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getErrorMessage(error: unknown) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { detail?: unknown } } }).response;
    if (typeof response?.data?.detail === "string") return response.data.detail;
  }
  if (error instanceof Error) return error.message;
  return "Could not reach the account service. Check the backend and try again.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const currentUser = await authApi.getCurrentUser();
      setUser(currentUser);
      setStatus("authenticated");
    } catch (requestError) {
      const unauthorized = typeof requestError === "object"
        && requestError !== null
        && "response" in requestError
        && (requestError as { response?: { status?: number } }).response?.status === 401;
      setUser(null);
      setStatus(unauthorized ? "unauthenticated" : "error");
      if (!unauthorized) setError(getErrorMessage(requestError));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const authenticate = useCallback(async (
    action: (email: string, password: string) => Promise<AuthUser>,
    email: string,
    password: string,
  ) => {
    setError(null);
    const authenticatedUser = await action(email, password);
    setUser(authenticatedUser);
    setStatus("authenticated");
  }, []);

  const login = useCallback(
    (email: string, password: string) => authenticate(authApi.login, email, password),
    [authenticate],
  );
  const register = useCallback(
    (email: string, password: string) => authenticate(authApi.register, email, password),
    [authenticate],
  );
  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  const value = useMemo(
    () => ({ status, user, error, login, register, logout, refresh }),
    [status, user, error, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
