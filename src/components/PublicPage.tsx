import type { ReactNode } from "react";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";

/** Chrome shared by every public marketing page. */
export function PublicPage({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="page-glow" aria-hidden="true" />
      <Navbar alwaysOn />
      <main className="page">{children}</main>
      <SiteFooter />
    </>
  );
}
