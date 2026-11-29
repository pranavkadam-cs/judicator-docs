import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Actor, Role } from "@/lib/dms-types";
import { ROLE_PROFILE } from "@/lib/dms-types";
import { useServerFn } from "@tanstack/react-start";
import { getSessionFn, loginFn, logoutFn } from "@/lib/auth.functions";
import { toast } from "sonner";

type AuthCtx = {
  actor: Actor | null;
  isPending: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  demoSwitchRole: (role: Role) => void;
};

const AuthContext = createContext<AuthCtx | null>(null);

export function ActorProvider({ children }: { children: ReactNode }) {
  const getSession = useServerFn(getSessionFn);
  const performLogin = useServerFn(loginFn);
  const performLogout = useServerFn(logoutFn);

  const [actor, setActor] = useState<Actor | null>(null);
  const [isPending, setIsPending] = useState(true);

  useEffect(() => {
    window.localStorage.removeItem("vigil.sessionId");
    getSession({ data: {} }).then(setActor).catch(() => setActor(null)).finally(() => setIsPending(false));
  }, [getSession]);

  async function login(email: string, password: string): Promise<boolean> {
    setIsPending(true);
    try {
      const res = await performLogin({ data: { email, password } });
      if (res.success && res.user) {
        const newActor: Actor = {
          id: res.user.id,
          name: res.user.name,
          badge: res.user.badge,
          role: res.user.role,
        };
        setActor(newActor);
        toast.success(`Welcome back, ${res.user.name}`);
        return true;
      } else {
        toast.error("login" in res ? String(res.login) : "Invalid credentials.");
        return false;
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to log in.");
      return false;
    } finally {
      setIsPending(false);
    }
  }

  async function logout() {
    try {
      await performLogout({ data: {} });
      setActor(null);
      toast.info("Logged out of session.");
    } catch { toast.error("Logout failed. Please retry."); }
  }

  function demoSwitchRole(role: Role) {
    if (!import.meta.env.DEV) return;
    const accounts = {
      ADMIN: ["admin", "admin123"], INVESTIGATOR: ["investigator", "invest123"],
      LEGAL_OFFICER: ["legal", "legal123"], COURT_OFFICER: ["court", "court123"], VIEWER: ["viewer", "viewer123"],
    } as const;
    const [name, password] = accounts[role];
    void login(`${name}@vigil.os`, password);
  }

  const value = useMemo<AuthCtx>(
    () => ({
      actor,
      isPending,
      login,
      logout,
      demoSwitchRole,
    }),
    [actor, isPending],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useActor() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useActor must be used inside ActorProvider");
  return ctx;
}

export function profileOf(role: Role) {
  return ROLE_PROFILE[role];
}
