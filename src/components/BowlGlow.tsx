import { useEffect, useRef } from "react";
import { useTheme } from "@/lib/theme";

const KEYS = [0, 0.03, 0.08, 0.18, 0.4, 0.66, 0.87, 1.15, 1.43, 1.8];
const TIP = [0.3, 0.45, 0.65, 0.8, 0.95, 1.05, 1.05, 1.1, 1.3, 2.4];
const HALF = [0.34, 0.38, 0.38, 0.38, 0.38, 0.46, 0.66, 0.9, 1.6, 3.0];
const SOFT = [0.22, 0.26, 0.22, 0.22, 0.19, 0.16, 0.13, 0.1, 0.1, 0.1];

const W = 96;
const H = 60;
const RND = 0.25;
const INTRO_MS = 1300;

type RGB = [number, number, number];
type Palette = { base: RGB; mid: RGB; hi: RGB };

const LIGHT: Palette = {
  base: [255, 255, 255],
  mid: [0xd2, 0xda, 0xff],
  hi: [0x8f, 0xd5, 0xf1],
};

const DARK: Palette = {
  base: [8, 15, 30],
  mid: [22, 48, 92],
  hi: [44, 118, 148],
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};

function sample(keys: number[], values: number[], q: number) {
  if (q <= keys[0]) return values[0];
  if (q >= keys[keys.length - 1]) return values[values.length - 1];

  for (let i = 1; i < keys.length; i++) {
    if (q <= keys[i]) {
      const t = (q - keys[i - 1]) / (keys[i] - keys[i - 1]);
      return values[i - 1] + (values[i] - values[i - 1]) * t;
    }
  }
  return values[values.length - 1];
}

function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const vx = bx - ax;
  const vy = by - ay;
  const len = vx * vx + vy * vy || 1e-6;
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / len);
  const dx = px - (ax + vx * t);
  const dy = py - (ay + vy * t);
  return dx * dx + dy * dy;
}

/**
 * The bowl-of-light background: a 96x60 canvas stretched to the viewport so
 * the browser's bilinear upscale turns it into a perfectly smooth gradient.
 */
export function BowlGlow() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const introDone = useRef(false);
  const dark = useTheme() === "dark";

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const palette = dark ? DARK : LIGHT;
    const [br, bg, bb] = palette.base;

    const image = ctx.createImageData(W, H);
    const data = image.data;

    const fillBase = () => {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = br;
        data[i + 1] = bg;
        data[i + 2] = bb;
        data[i + 3] = 255;
      }
    };

    const runIntro = !introDone.current;
    introDone.current = true;

    let tip = runIntro ? -0.3 : sample(KEYS, TIP, window.scrollY / window.innerHeight);
    let half = runIntro
      ? 0.3
      : sample(KEYS, HALF, window.scrollY / window.innerHeight);
    let soft = runIntro ? 0.1 : sample(KEYS, SOFT, window.scrollY / window.innerHeight);
    let raf = 0;
    const start = performance.now();

    const draw = (tipValue: number, halfValue: number, softValue: number) => {
      if (tipValue < 0.002) {
        fillBase();
        ctx.putImageData(image, 0, 0);
        return;
      }

      const aspect = window.innerWidth / window.innerHeight;
      const xs = new Float64Array(48);
      const ys = new Float64Array(48);

      for (let i = 0; i < 48; i++) {
        const yy = -0.3 + (tipValue + 0.3) * (i / 47);
        ys[i] = yy;
        xs[i] = halfValue * aspect * Math.pow(Math.max(0, 1 - yy / tipValue), 0.72);
      }

      const span = softValue * 2;

      for (let y = 0; y < H; y++) {
        const py = (y + 0.5) / H;
        const insideRow = py < tipValue;
        const edge =
          halfValue * aspect * Math.pow(Math.max(0, 1 - py / tipValue), 0.72);

        for (let x = 0; x < W; x++) {
          const px = Math.abs((x + 0.5) / W - 0.5) * aspect;

          let d2 = Infinity;
          for (let i = 0; i < 47; i++) {
            const dist = segmentDistance(px, py, xs[i], ys[i], xs[i + 1], ys[i + 1]);
            if (dist < d2) d2 = dist;
          }

          let sd = Math.sqrt(d2);
          if (insideRow && px < edge) sd = -sd;
          sd -= RND;

          const g = 1 - smooth((sd + softValue) / span);

          let r: number;
          let gr: number;
          let b: number;

          if (g < 0.38) {
            const t = smooth(g / 0.38);
            r = br + (palette.mid[0] - br) * t;
            gr = bg + (palette.mid[1] - bg) * t;
            b = bb + (palette.mid[2] - bb) * t;
          } else {
            const t = smooth((g - 0.38) / 0.62);
            r = palette.mid[0] + (palette.hi[0] - palette.mid[0]) * t;
            gr = palette.mid[1] + (palette.hi[1] - palette.mid[1]) * t;
            b = palette.mid[2] + (palette.hi[2] - palette.mid[2]) * t;
          }

          const o = (y * W + x) * 4;
          data[o] = r;
          data[o + 1] = gr;
          data[o + 2] = b;
          data[o + 3] = 255;
        }
      }

      ctx.putImageData(image, 0, 0);
    };

    const frame = (now: number) => {
      const elapsed = now - start;
      const q = window.scrollY / window.innerHeight;

      if (runIntro && elapsed < INTRO_MS) {
        const k = smooth((elapsed - 250) / 1050);
        tip = -0.3 + (sample(KEYS, TIP, 0) + 0.3) * k;
        half = 0.3 + (sample(KEYS, HALF, 0) - 0.3) * k;
        soft = 0.1 + (sample(KEYS, SOFT, 0) - 0.1) * k;
      } else {
        const targetTip =
          sample(KEYS, TIP, q) + Math.sin(now * 0.00033 + 1.3) * 0.02;
        const targetHalf =
          sample(KEYS, HALF, q) + Math.sin(now * 0.0005) * 0.015;
        const targetSoft = sample(KEYS, SOFT, q);

        tip += (targetTip - tip) * 0.12;
        half += (targetHalf - half) * 0.12;
        soft += (targetSoft - soft) * 0.12;
      }

      draw(tip, half, soft);
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [dark]);

  return (
    <div className="atmo" aria-hidden="true">
      <canvas id="bg" ref={canvasRef} width={W} height={H} />
    </div>
  );
}
