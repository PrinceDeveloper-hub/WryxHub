import { useCallback, useEffect, useRef } from "react";
import { useMotionValueEvent, useScroll } from "framer-motion";
import { Reveal, type RevealHandle, type RevealSeg } from "@/components/Reveal";
import { useTheme } from "@/lib/theme";
import { statementProgress, statementRise } from "@/lib/scroll";

const LINES: RevealSeg[][] = [
  [{ text: "Hal is an AI teammate" }],
  [{ text: "that joins every room, keeps the notes, finds the" }],
  [{ text: "decisions, turns talk into tasks and follows up" }],
  [{ text: "so your team never leaves a meeting behind" }],
];

const LABEL =
  "Hal is an AI teammate that joins every room, keeps the notes, finds the decisions, turns talk into tasks and follows up so your team never leaves a meeting behind";

export function Statement() {
  const reveal = useRef<RevealHandle>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const { scrollY } = useScroll();
  const dark = useTheme() === "dark";

  const update = useCallback((q: number) => {
    reveal.current?.paint(statementProgress(q));

    const rise = statementRise(q);
    const offset = 0.205 * (1 - rise) * (1 - rise) * window.innerHeight;

    if (text.current) {
      text.current.style.transform = `translateY(${offset.toFixed(1)}px)`;
    }
  }, []);

  useMotionValueEvent(scrollY, "change", (y) => {
    update(y / window.innerHeight);
  });

  useEffect(() => {
    const run = () => update(window.scrollY / window.innerHeight);
    run();
    window.addEventListener("resize", run);
    return () => window.removeEventListener("resize", run);
  }, [update]);

  return (
    <section id="statement" className="statement">
      <div className="pin">
        <p id="stmt" ref={text} className="stmt" aria-label={LABEL}>
          <Reveal
            ref={reveal}
            segments={LINES}
            spread={0.16}
            ghost={dark ? "#1b2a45" : "#ffffff"}
            accent={dark ? "#5aa0ff" : "#3f7cff"}
            final={dark ? "#edf2ff" : "#0b1d3a"}
            highlight={dark ? "#8aa8ff" : "#5b7cf0"}
          />
        </p>
      </div>
    </section>
  );
}
