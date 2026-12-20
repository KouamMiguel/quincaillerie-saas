import { APP_NAME } from "@/config/app";
import { cn } from "@/lib/cn";

/** Marque : un écrou hexagonal stylisé, sobre et reconnaissable en petite taille. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("h-9 w-9", className)} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#164b72" />
      <path d="M24 9.5 36.6 16.75v14.5L24 38.5 11.4 31.25v-14.5z" fill="#fff" />
      <circle cx="24" cy="24" r="6.2" fill="#164b72" />
      <path d="M33.5 33.5 40 40" stroke="#f27a1d" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">{APP_NAME}</span>}
    </span>
  );
}
