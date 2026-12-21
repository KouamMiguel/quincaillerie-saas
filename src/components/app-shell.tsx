"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Users,
  Truck,
  Receipt,
  LineChart,
  FileBarChart,
  Sparkles,
  Settings,
  UserCog,
  BookOpen,
  CreditCard,
  Menu,
  X,
  LogOut,
  Moon,
  Sun,
  ShieldCheck,
  Wifi,
  WifiOff,
  Wallet,
  ScrollText,
  CloudUpload,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "./logo";
import { useAuth, useTheme } from "./providers";
import { useCompany } from "./company-context";
import { Badge, cn } from "./ui";
import { daysUntil } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/subscription";
import { mediaUrl } from "@/lib/supabase";
import { useOnline } from "@/lib/hooks";
import { useOutbox } from "@/lib/offline/outbox";

export type NavItem = { href: string; label: string; icon: LucideIcon; phase?: number };

/** `phase` = module pas encore livré (affiché honnêtement comme « bientôt »). */
export const APP_NAV: NavItem[] = [
  { href: "/app/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/app/vendre/", label: "Vendre", icon: ShoppingCart },
  { href: "/app/ventes/", label: "Ventes", icon: ScrollText },
  { href: "/app/caisse/", label: "Caisse", icon: Wallet },
  { href: "/app/produits/", label: "Produits", icon: Package },
  { href: "/app/stock/", label: "Stock", icon: Boxes },
  { href: "/app/clients/", label: "Clients et crédits", icon: Users },
  { href: "/app/fournisseurs/", label: "Fournisseurs", icon: Truck },
  { href: "/app/depenses/", label: "Dépenses", icon: Receipt },
  { href: "/app/finances/", label: "Résultat du mois", icon: LineChart },
  { href: "/app/rapports/", label: "Rapports", icon: FileBarChart },
  { href: "/app/assistant/", label: "Assistant IA", icon: Sparkles, phase: 6 },
  { href: "/app/equipe/", label: "Équipe", icon: UserCog },
  { href: "/app/parametres/", label: "Paramètres", icon: Settings },
  { href: "/app/abonnement/", label: "Abonnement", icon: CreditCard },
  { href: "/guide/", label: "Guide de démarrage", icon: BookOpen },
];

const MOBILE_TABS = ["/app/", "/app/vendre/", "/app/ventes/", "/app/produits/"];


function isActive(pathname: string, href: string) {
  const p = pathname.endsWith("/") ? pathname : pathname + "/";
  return href === "/app/" ? p === "/app/" : p.startsWith(href);
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { isPlatformAdmin } = useAuth();
  return (
    <nav className="space-y-0.5">
      {APP_NAV.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-brand-50 text-brand-800 dark:bg-brand-900/50 dark:text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
            )}
          >
            <item.icon className={cn("h-5 w-5", active ? "text-brand-700 dark:text-brand-300" : "text-slate-400")} />
            <span className="flex-1">{item.label}</span>
            {item.phase && <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Bientôt</span>}
          </Link>
        );
      })}
      {isPlatformAdmin && (
        <Link
          href="/admin/"
          onClick={onNavigate}
          className="mt-3 flex items-center gap-3 rounded-xl border border-dashed border-accent-400 px-3 py-2.5 text-sm font-semibold text-accent-700 hover:bg-accent-50 dark:text-accent-400 dark:hover:bg-accent-700/10"
        >
          <ShieldCheck className="h-5 w-5" /> Espace Super Admin
        </Link>
      )}
    </nav>
  );
}

function CompanyBadge() {
  const { company, role } = useCompany();
  const logo = mediaUrl(company.logo_path);
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className="h-9 w-9 rounded-lg object-cover" />
      ) : (
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-sm font-bold text-white">
          {company.name.slice(0, 2).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{company.name}</p>
        <p className="text-xs text-slate-500">{ROLE_LABEL[role] ?? role}</p>
      </div>
    </div>
  );
}

function UserActions() {
  const { signOut, user } = useAuth();
  const { theme, toggle } = useTheme();
  return (
    <div className="space-y-1 border-t border-slate-100 pt-3 dark:border-slate-800">
      <p className="truncate px-3 text-xs text-slate-500">{user?.email}</p>
      <button onClick={toggle} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        {theme === "dark" ? "Mode clair" : "Mode sombre"}
      </button>
      <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
        <LogOut className="h-4 w-4" /> Se déconnecter
      </button>
    </div>
  );
}

function SubscriptionBanner() {
  const { state, subscription } = useCompany();
  const days = daysUntil(subscription?.current_period_end);
  if (state === "trial" && days !== null && days <= 7) {
    return (
      <Banner tone="info">
        Votre essai gratuit se termine dans <strong>{days} jour{days > 1 ? "s" : ""}</strong>.{" "}
        <Link href="/app/abonnement/" className="font-semibold underline">Choisir une offre</Link>
      </Banner>
    );
  }
  if (state === "active" && days !== null && days <= 3) {
    return (
      <Banner tone="info">
        Votre abonnement expire dans {days} jour{days > 1 ? "s" : ""}.{" "}
        <Link href="/app/abonnement/" className="font-semibold underline">Renouveler</Link>
      </Banner>
    );
  }
  if (state === "grace") {
    return (
      <Banner tone="warning">
        Abonnement expiré : délai de grâce en cours. <Link href="/app/abonnement/" className="font-semibold underline">Renouveler maintenant</Link>
      </Banner>
    );
  }
  if (state === "expired") {
    return (
      <Banner tone="danger">
        Abonnement expiré : consultation et export uniquement, vos données sont conservées.{" "}
        <Link href="/app/abonnement/" className="font-semibold underline">Réactiver</Link>
      </Banner>
    );
  }
  if (state === "suspended") {
    return (
      <Banner tone="danger">
        Boutique suspendue{subscription?.suspension_reason ? ` : ${subscription.suspension_reason}` : ""}. Consultation uniquement.{" "}
        <Link href="/app/abonnement/" className="font-semibold underline">En savoir plus</Link>
      </Banner>
    );
  }
  return null;
}

function Banner({ tone, children }: { tone: "info" | "warning" | "danger"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "px-4 py-2 text-center text-sm",
        tone === "info" && "bg-brand-700 text-white",
        tone === "warning" && "bg-amber-400 text-amber-950",
        tone === "danger" && "bg-red-600 text-white",
      )}
    >
      {children}
    </div>
  );
}

/** Ventes enregistrées sur l'appareil et pas encore envoyées. */
function OutboxBadge() {
  const { user } = useAuth();
  const { pending, errors } = useOutbox(user?.id);
  if (!pending && !errors) return null;
  return (
    <Link href="/app/ventes/" data-testid="outbox-badge">
      <Badge tone={errors ? "danger" : "warning"}>
        <CloudUpload className="h-3 w-3" />
        {pending + errors} vente{pending + errors > 1 ? "s" : ""} {errors ? "à vérifier" : "en attente"}
      </Badge>
    </Link>
  );
}

function OnlineBadge() {
  const online = useOnline();
  return online ? (
    <Badge tone="success" className="hidden sm:inline-flex">
      <Wifi className="h-3 w-3" /> En ligne
    </Badge>
  ) : (
    <Badge tone="warning">
      <WifiOff className="h-3 w-3" /> Hors ligne
    </Badge>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // Le menu mobile se referme à chaque changement de page
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawer = drawerPath === pathname;
  const setDrawer = (open: boolean) => setDrawerPath(open ? pathname : null);

  return (
    <div className="min-h-dvh lg:flex">
      {/* Barre latérale (ordinateur / tablette paysage) */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-slate-200 bg-white p-4 lg:flex dark:border-slate-800 dark:bg-slate-900">
        <Logo />
        <CompanyBadge />
        <div className="flex-1">
          <NavLinks />
        </div>
        <UserActions />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <SubscriptionBanner />
        {/* En-tête mobile */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
          <Logo compact />
          <div className="flex items-center gap-1.5">
            <OutboxBadge />
            <OnlineBadge />
          </div>
        </header>
        <div className="hidden justify-end gap-2 px-6 pt-4 lg:flex">
          <OutboxBadge />
          <OnlineBadge />
        </div>
        <main className="pb-safe mx-auto w-full max-w-6xl flex-1 px-4 pt-4 sm:px-6">{children}</main>
      </div>

      {/* Barre d'onglets mobile */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {MOBILE_TABS.map((href) => {
          const item = APP_NAV.find((n) => n.href === href)!;
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                active ? "text-brand-700 dark:text-brand-300" : "text-slate-500",
              )}
            >
              <item.icon className="h-5 w-5" />
              {href === "/app/" ? "Accueil" : item.label}
            </Link>
          );
        })}
        <button onClick={() => setDrawer(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
          <Menu className="h-5 w-5" />
          Menu
        </button>
      </nav>

      {/* Menu complet mobile */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal aria-label="Menu">
          <div className="absolute inset-0 bg-slate-950/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[85%] max-w-sm flex-col gap-4 overflow-y-auto bg-white p-4 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <Logo />
              <button onClick={() => setDrawer(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Fermer le menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <CompanyBadge />
            <div className="flex-1">
              <NavLinks onNavigate={() => setDrawer(false)} />
            </div>
            <UserActions />
          </div>
        </div>
      )}
    </div>
  );
}
