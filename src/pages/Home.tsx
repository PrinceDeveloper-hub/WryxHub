import { BowlGlow } from "@/components/BowlGlow";
import { Closing } from "@/components/Closing";
import { Features } from "@/components/Features";
import { Hero } from "@/components/Hero";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { Split } from "@/components/Split";
import { Statement } from "@/components/Statement";

export default function Home() {
  return (
    <>
      <BowlGlow />
      <Navbar />
      <main className="relative z-10">
        <Hero />
        <Statement />
        <Split />
        <Features />
        <Closing />
      </main>
      <SiteFooter />
    </>
  );
}
