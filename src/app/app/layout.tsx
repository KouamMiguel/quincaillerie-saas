import type { ReactNode } from "react";
import { CompanyProvider } from "@/components/company-context";
import { AppShell } from "@/components/app-shell";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <CompanyProvider>
      <AppShell>{children}</AppShell>
    </CompanyProvider>
  );
}
