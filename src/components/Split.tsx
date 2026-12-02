import { useCallback, useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "framer-motion";
import { Reveal, type RevealHandle, type RevealSeg } from "@/components/Reveal";
import { clamp, ROOM_IMAGE } from "@/lib/scroll";
import { cn } from "@/lib/utils";

const LINES: RevealSeg[][] = [
  [{ text: "Meetings that stay" }],
  [{ text: "in the conversation" }],
];

const LABEL = "Meetings that stay in the conversation";

export function Split() {
  const section = useRef<HTMLElement | null>(null);
  const reveal = useRef<RevealHandle>(null);
  const [rowIn, setRowIn] = useState(false);

  const { scrollYProgress } = useScroll({
    target: section,
    offset: ["start end", "start start"],
  });

  const scale = useTransform(scrollYProgress, [0, 1], [1.08, 1]);

  const paint = useCallback((progress: number) => {
    const p = clamp((progress - 0.2) / 0.65);
    reveal.current?.paint(p);
    setRowIn(p > 0.92);
  }, []);

  useMotionValueEvent(scrollYProgress, "change", paint);

  useEffect(() => {
    paint(0);
  }, [paint]);

  return (
    <section id="split" ref={section} className="split">
      <div className="split-l">
        <h2 id="h2" className="h2" aria-label={LABEL}>
          <Reveal
            ref={reveal}
            segments={LINES}
            spread={0.35}
            ghost="#5c6f92"
            accent="#8fe6f4"
            final="#ffffff"
            highlight="#8fb6ff"
          />
        </h2>

        <div id="row" className={cn("row", rowIn && "in")}>
          <h3>Every team room</h3>
          <p>
            <span>Talk here. Meet here. Keep the record here.</span> Go live
            from any conversation and the summary, decisions and action items
            land back in the same thread — not in a separate app nobody opens.
          </p>
        </div>
      </div>

      <div className="split-r">
        <motion.img
          id="split-img"
          className="split-img"
          src={ROOM_IMAGE}
          alt="A team talking around a table in a sunlit meeting room"
          style={{ scale }}
        />
      </div>
    </section>
  );
}
