import { createContext, useContext, useMemo, type ReactNode } from "react";
import { authClient } from "./auth-client";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
  role: string;
};

export type AuthSession = {
  id: string;
  userId: string;
  expiresAt: string;
};

type AuthCtx = {
  user: AuthUser | null;
  session: AuthSession | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ error: Error | null }>;
  resetPassword: (token: string, newPassword: string) => Promise<{ error: Error | null }>;
};

const Ctx = createContext<AuthCtx | null>(null);

function toError(error: { message?: string } | null | undefined): Error | null {
  if (!error) return null;
  return new Error(error.message || "Something went wrong. Please try again.");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data, isPending } = authClient.useSession();

  const user = useMemo<AuthUser | null>(() => {
    const u = data?.user;
    if (!u) return null;
    const role = (u as { role?: string | null }).role;
    return {
      id: u.id,
      email: u.email,
      name: u.name ?? "",
      image: u.image ?? null,
      role: role || "user",
    };
  }, [data?.user]);

  const session = useMemo<AuthSession | null>(() => {
    const s = data?.session;
    if (!s) return null;
    const expiresAt =
      s.expiresAt instanceof Date ? s.expiresAt.toISOString() : String(s.expiresAt);
    return { id: s.id, userId: s.userId, expiresAt };
  }, [data?.session]);

  const value = useMemo<AuthCtx>(
    () => ({
      user,
      session,
      loading: isPending,
      signIn: async (email, password) => {
        const { error } = await authClient.signIn.email({ email, password });
        return { error: toError(error) };
      },
      signUp: async (email, password, displayName) => {
        const { error } = await authClient.signUp.email({
          email,
          password,
          name: displayName,
        });
        return { error: toError(error) };
      },
      signOut: async () => {
        await authClient.signOut();
      },
      requestPasswordReset: async (email) => {
        const { error } = await authClient.requestPasswordReset({
          email,
          redirectTo: `${window.location.origin}/auth?reset=1`,
        });
        return { error: toError(error) };
      },
      resetPassword: async (token, newPassword) => {
        const { error } = await authClient.resetPassword({ token, newPassword });
        return { error: toError(error) };
      },
    }),
    [user, session, isPending],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
