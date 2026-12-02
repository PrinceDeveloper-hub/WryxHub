import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import { clamp } from "@/lib/scroll";

type RGB = [number, number, number];

export type RevealSeg = { text: string; hl?: boolean };
export type RevealHandle = { paint: (p: number) => void };

type Props = {
  segments: RevealSeg[][];
  spread: number;
  ghost: string;
  accent: string;
  final: string;
  highlight?: string;
};

type Tok =
  | { kind: "space"; text: string }
  | { kind: "word"; chars: { ch: string; index: number }[] };

const HL_FINAL = "#5b7cf0";

function hex(value: string): RGB {
  const h = value.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/**
 * Split text into per-character spans and paint them as a scroll (or time)
 * driven reveal: invisible -> blurred ghost -> accent -> final colour.
 */
export const Reveal = forwardRef<RevealHandle, Props>(function Reveal(
  { segments, spread, ghost, accent, final, highlight = HL_FINAL },
  ref,
) {
  const spans = useRef<Array<HTMLSpanElement | null>>([]);
  const lastProgress = useRef<number | null>(null);

  const built = useMemo(() => {
    const finals: RGB[] = [];
    let index = 0;

    const lines = segments.map((line) =>
      line.flatMap<Tok>((seg) => {
        const bits = seg.text.split(/(\s+)/).filter(Boolean);

        return bits.map((bit) => {
          if (/^\s+$/.test(bit)) {
            for (let k = 0; k < bit.length; k++) {
              finals[index + k] = hex(seg.hl ? highlight : final);
            }
            index += bit.length;
            return { kind: "space", text: bit };
          }

          const chars = Array.from(bit).map((ch) => {
            finals[index] = hex(seg.hl ? highlight : final);
            return { ch, index: index++ };
          });

          return { kind: "word", chars };
        });
      }),
    );

    return { lines, finals, total: index };
  }, [segments, final, highlight]);

  const paint = useCallback(
    (p: number) => {
      const { total, finals } = built;
      if (!total) return;

      lastProgress.current = p;

      const g = hex(ghost);
      const a = hex(accent);
      const progress = clamp(p);

      for (let i = 0; i < total; i++) {
        const el = spans.current[i];
        if (!el) continue;

        const t = clamp((progress * (1 + spread) - i / total) / spread);
        const up = clamp(t / 0.35);
        const mid = clamp((t - 0.35) / 0.35);
        const out = clamp((t - 0.7) / 0.3);

        let color: RGB;
        let blur: number;

        if (t < 0.35) {
          color = g;
          blur = 8 - 6.5 * up;
        } else if (t < 0.7) {
          color = mix(g, a, mid);
          blur = 1.5 * (1 - mid);
        } else {
          color = mix(a, finals[i] ?? a, out);
          blur = 0;
        }

        el.style.opacity = up.toFixed(3);
        el.style.color = `rgb(${color[0] | 0},${color[1] | 0},${color[2] | 0})`;
        el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none";
      }
    },
    [accent, built, ghost, spread],
  );

  useImperativeHandle(ref, () => ({ paint }), [paint]);

  // The spans are painted imperatively, so a palette change (light/dark) has to
  // re-apply the last painted state or the text keeps its old colours.
  useEffect(() => {
    if (lastProgress.current !== null) paint(lastProgress.current);
  }, [paint]);

  return (
    <span aria-hidden="true">
      {built.lines.map((tokens, lineIndex) => (
        <span key={lineIndex}>
          {lineIndex > 0 && (
            <>
              <br className="rv-br" />{" "}
            </>
          )}
          {tokens.map((tok, tokIndex) =>
            tok.kind === "space" ? (
              <span key={tokIndex}>{tok.text}</span>
            ) : (
              <span className="rv-w" key={tokIndex}>
                {tok.chars.map((c) => (
                  <span
                    className="rv-ch"
                    key={c.index}
                    ref={(el) => {
                      spans.current[c.index] = el;
                    }}
                  >
                    {c.ch}
                  </span>
                ))}
              </span>
            ),
          )}
        </span>
      ))}
    </span>
  );
});
