"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Store, Wallet, Tags, Settings, LogOut, ArrowLeft, Moon, Sun, ShieldCheck } from "lucide-react";
import { Logo } from "./logo";
import { useAuth, useTheme } from "./providers";
import { FullPageSpinner, cn } from "./ui";
import { supabase } from "@/lib/supabase";

const NAV = [
  { href: "/admin/", label: "Vue d'ensemble", icon: LayoutDashboard },
  { href: "/admin/boutiques/", label: "Boutiques", icon: Store },
  { href: "/admin/paiements/", label: "Paiements", icon: Wallet },
  { href: "/admin/offres/", label: "Offres et tarifs", icon: Tags },
  { href: "/admin/parametres/", label: "Paramètres", icon: Settings },
];

function active(pathname: string, href: string) {
  const p = pathname.endsWith("/") ? pathname : pathname + "/";
  if (href === "/admin/") return p === "/admin/";
  if (href === "/admin/boutiques/") return p.startsWith("/admin/boutique");
  return p.startsWith(href);
}

export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [hasCompany, setHasCompany] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/connexion/");
      return;
    }
    const sb = supabase();
    // Le droit d'accès est vérifié par la base (is_platform_admin), et chaque fonction admin le revérifie.
    sb.rpc("is_platform_admin").then(({ data }) => {
      if (!data) router.replace("/app/");
      else setAllowed(true);
    });
    sb.from("company_members").select("id").eq("user_id", user.id).limit(1).then(({ data }) => setHasCompany(Boolean(data?.length)));
  }, [loading, user, router]);

  if (!allowed) return <FullPageSpinner label="Vérification des accès…" />;

  return (
    <div className="min-h-dvh lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-4 border-r border-slate-200 bg-white p-4 lg:flex dark:border-slate-800 dark:bg-slate-900">
        <Logo />
        <p className="flex items-center gap-2 rounded-xl bg-accent-50 px-3 py-2 text-xs font-bold uppercase tracking-wide text-accent-700 dark:bg-accent-700/15 dark:text-accent-400">
          <ShieldCheck className="h-4 w-4" /> Super Admin
        </p>
        <nav className="flex-1 space-y-0.5">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                active(pathname, n.href)
                  ? "bg-brand-50 text-brand-800 dark:bg-brand-900/50 dark:text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
              )}
            >
              <n.icon className="h-5 w-5" /> {n.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-1 border-t border-slate-100 pt-3 dark:border-slate-800">
          {hasCompany && (
            <Link href="/app/" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <ArrowLeft className="h-4 w-4" /> Ma boutique
            </Link>
          )}
          <button onClick={toggle} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {theme === "dark" ? "Mode clair" : "Mode sombre"}
          </button>
          <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            <LogOut className="h-4 w-4" /> Se déconnecter
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Navigation mobile : onglets défilants */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex h-14 items-center justify-between px-4">
            <Logo compact />
            <span className="rounded-full bg-accent-50 px-2.5 py-1 text-xs font-bold text-accent-700 dark:bg-accent-700/15 dark:text-accent-400">Super Admin</span>
            <button onClick={signOut} className="rounded-lg p-2 text-slate-500" aria-label="Se déconnecter">
              <LogOut className="h-5 w-5" />
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium",
                  active(pathname, n.href) ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
                )}
              >
                <n.icon className="h-4 w-4" /> {n.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
