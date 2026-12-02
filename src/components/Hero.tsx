import { useEffect, useRef } from "react";
import { animate } from "framer-motion";
import { DemoButton } from "@/components/DemoButton";
import { Reveal, type RevealHandle, type RevealSeg } from "@/components/Reveal";
import { useTheme } from "@/lib/theme";

const LINES: RevealSeg[][] = [
  [{ text: "Meet " }, { text: "Hal", hl: true }, { text: ", your AI teammate" }],
  [{ text: "for every conversation" }],
];

const LABEL = "Meet Hal, your AI teammate for every conversation";

function Logos() {
  return (
    <div className="logos">
      <div className="logo fade-up">
        <svg viewBox="0 0 28 20" aria-hidden="true">
          <path
            d="M2 7.5c2.4-1.7 4.8-1.7 7.2 0s4.8 1.7 7.2 0 4.8-1.7 7.2 0M2 12c2.4-1.7 4.8-1.7 7.2 0s4.8 1.7 7.2 0 4.8-1.7 7.2 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <span className="mk">LUMEN</span>
      </div>

      <div className="logo fade-up">
        <em>Northwind</em>
      </div>

      <div className="logo fade-up">
        <span className="flex items-end gap-[3px]" aria-hidden="true">
          <span className="block h-[10px] w-[3px] bg-current" />
          <span className="block h-[15px] w-[3px] bg-current" />
          <span className="block h-[12px] w-[3px] bg-current" />
        </span>
        <span className="mk">FIELDSTONE</span>
      </div>

      <div className="logo fade-up">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M10 2.5 18 17H2Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
        <span className="mk text-[11px] font-medium tracking-[.32em]">
          KESTREL
        </span>
      </div>

      <div className="logo fade-up">
        <span className="border-2 border-current px-[7px] py-[2px] text-[16px] font-extrabold leading-none tracking-[-.02em]">
          ORBIT
        </span>
      </div>

      <div className="logo fade-up">
        <svg viewBox="0 0 16 18" className="h-[18px]" aria-hidden="true">
          <path
            d="M3 2v14M13 2v14M3 9h10"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
          />
        </svg>
        <span className="mk">MERIDIAN</span>
      </div>

      <div className="logo fade-up">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle
            cx="10"
            cy="10"
            r="7.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle cx="10" cy="10" r="2.4" fill="currentColor" />
        </svg>
        <span className="mk text-[15px] font-medium">sundial</span>
      </div>

      <div className="logo fade-up">
        <svg viewBox="0 0 26 16" className="h-[16px]" aria-hidden="true">
          <path d="M1 15 7.5 3.2 12 10.4 15.4 5 25 15Z" fill="currentColor" />
        </svg>
        <span className="mk text-[11px] tracking-[.24em]">PARALLEL</span>
      </div>
    </div>
  );
}

export function Hero() {
  const reveal = useRef<RevealHandle>(null);
  const dark = useTheme() === "dark";

  useEffect(() => {
    let stop: (() => void) | undefined;

    const id = requestAnimationFrame(() => {
      document.body.classList.add("ready");

      const controls = animate(0, 1, {
        duration: 1.25,
        ease: [0.22, 0.7, 0.2, 1],
        onUpdate: (value) => reveal.current?.paint(value),
      });

      stop = () => controls.stop();
    });

    return () => {
      cancelAnimationFrame(id);
      stop?.();
      document.body.classList.remove("ready");
    };
  }, []);

  return (
    <section id="hero" className="hero">
      <h1 id="h1" className="h1" aria-label={LABEL}>
        <Reveal
          ref={reveal}
          segments={LINES}
          spread={0.35}
          ghost={dark ? "#1b2a45" : "#ffffff"}
          accent={dark ? "#5aa0ff" : "#3f7cff"}
          final={dark ? "#edf2ff" : "#0b1d3a"}
          highlight={dark ? "#8aa8ff" : "#5b7cf0"}
        />
      </h1>

      <p className="trust fade-up">Teams meet, talk and decide on WryxHub</p>

      <DemoButton
        size="lg"
        className="hero-cta fade-up"
        label="Join a live room"
        to="/join"
      />

      <Logos />
    </section>
  );
}
