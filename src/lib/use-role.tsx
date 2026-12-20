import { useAuth } from "@/lib/auth";

export function useIsAdmin() {
  const { user, loading } = useAuth();
  return { isAdmin: user?.role === "admin", loading };
}
