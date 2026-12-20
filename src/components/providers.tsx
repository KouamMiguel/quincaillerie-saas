"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { CheckCircle2, AlertTriangle, XCircle, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/components/ui";

/* ================================================================ Thème */
type Theme = "light" | "dark";
const ThemeCtx = createContext<{ theme: Theme; toggle: () => void }>({ theme: "light", toggle: () => {} });

function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);
  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem("theme", next);
      } catch {}
      return next;
    });
  }, []);
  return <ThemeCtx.Provider value={{ theme, toggle }}>{children}</ThemeCtx.Provider>;
}
export const useTheme = () => useContext(ThemeCtx);

/* ========================================================= Notifications */
type ToastTone = "success" | "error" | "warning";
type ToastItem = { id: number; tone: ToastTone; message: string };
const ToastCtx = createContext<(message: string, tone?: ToastTone) => void>(() => {});

function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const push = useCallback((message: string, tone: ToastTone = "success") => {
    const id = nextId.current++;
    setItems((list) => [...list, { id, tone, message }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), tone === "error" ? 6000 : 3500);
  }, []);
  const icons = { success: CheckCircle2, error: XCircle, warning: AlertTriangle };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3" aria-live="polite">
        {items.map((t) => {
          const Icon = icons[t.tone];
          return (
            <div
              key={t.id}
              className={cn(
                "pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-lg",
                t.tone === "success" && "border-emerald-200 bg-white text-emerald-900 dark:border-emerald-900 dark:bg-slate-900 dark:text-emerald-200",
                t.tone === "error" && "border-red-200 bg-white text-red-900 dark:border-red-900 dark:bg-slate-900 dark:text-red-200",
                t.tone === "warning" && "border-amber-200 bg-white text-amber-900 dark:border-amber-900 dark:bg-slate-900 dark:text-amber-200",
              )}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="flex-1">{t.message}</p>
              <button onClick={() => setItems((l) => l.filter((x) => x.id !== t.id))} aria-label="Fermer" className="opacity-60 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ========================================================== Session */
type AuthState = {
  loading: boolean;
  session: Session | null;
  user: User | null;
  isPlatformAdmin: boolean;
  signOut: () => Promise<void>;
};
const AuthCtx = createContext<AuthState>({
  loading: true,
  session: null,
  user: null,
  isPlatformAdmin: false,
  signOut: async () => {},
});

function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);

  useEffect(() => {
    const sb = supabase();
    let active = true;
    sb.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setLoading(false);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) {
      setIsPlatformAdmin(false);
      return;
    }
    supabase()
      .rpc("is_platform_admin")
      .then(({ data }) => setIsPlatformAdmin(Boolean(data)));
  }, [userId]);

  const signOut = useCallback(async () => {
    await supabase().auth.signOut();
    try {
      localStorage.removeItem("active_company");
    } catch {}
    // Rechargement complet volontaire : vide tout l'état en mémoire de l'ancienne session
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/connexion/";
  }, []);

  const value = useMemo(
    () => ({ loading, session, user: session?.user ?? null, isPlatformAdmin, signOut }),
    [loading, session, isPlatformAdmin, signOut],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);

/* ========================================================== Racine */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
