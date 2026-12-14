import { useEffect, useRef } from 'react';

interface MatrixCanvasProps {
  active: boolean;
}

export function MatrixCanvas({ active }: MatrixCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let drops: number[] = [];
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const cols = Math.floor(canvas.width / 18);
      drops = Array(Math.max(1, cols)).fill(1);
    };

    resize();
    window.addEventListener('resize', resize);

    const chars = '01WRYXOSHEX7F9A2C';
    const interval = window.setInterval(() => {
      if (!active) return;
      ctx.fillStyle = 'rgba(3, 20, 39, 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#10B981';
      ctx.font = '12px "Space Mono", monospace';
      for (let i = 0; i < drops.length; i++) {
        const text = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillText(text, i * 18, drops[i] * 18);
        if (drops[i] * 18 > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i]++;
      }
    }, 65);

    return () => {
      window.removeEventListener('resize', resize);
      window.clearInterval(interval);
    };
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-surface-enter ${
        active ? 'opacity-35' : 'opacity-0'
      }`}
    />
  );
}
