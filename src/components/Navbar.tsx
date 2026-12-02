import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useMotionValueEvent, useScroll } from "framer-motion";
import { DemoButton } from "@/components/DemoButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";
import { statementProgress } from "@/lib/scroll";

const LINKS = [
  { label: "Product", to: "/product" },
  { label: "Pricing", to: "/pricing" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

export function Navbar({ alwaysOn = false }: { alwaysOn?: boolean }) {
  const [on, setOn] = useState(false);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, "change", (y) => {
    setOn(statementProgress(y / window.innerHeight) > 0.4);
  });

  useEffect(() => {
    setOn(statementProgress(window.scrollY / window.innerHeight) > 0.4);
  }, []);

  return (
    <header id="nav" className={cn("nav", (on || alwaysOn) && "on")}>
      <Link className="brand" to="/" aria-label="WryxHub home">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="12" fill="#5b7cf0" />
          <path
            d="M5 10.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0M5 14.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0"
            fill="none"
            stroke="#fff"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        <span>WryxHub</span>
      </Link>

      <nav className="links" aria-label="Main">
        {LINKS.map((link) => (
          <Link key={link.label} to={link.to}>
            {link.label}
          </Link>
        ))}
      </nav>

      <div className="nav-right">
        <ThemeToggle />
        <Link className="login" to="/join">
          Join
        </Link>
        <div className="navcta">
          <DemoButton label="Create" to="/create" className="w-[142px]" />
        </div>
      </div>
    </header>
  );
}
