import React, { useRef, useState } from 'react';

interface Tilt3DProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'article' | 'section';
}

/** Pointer-driven 3D tilt that respects reduced-motion settings. */
export function Tilt3D({ children, className = '', as = 'div', ...rest }: Tilt3DProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [transform, setTransform] = useState('');

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTransform(
      `perspective(1100px) rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 10).toFixed(2)}deg) translateZ(6px)`
    );
  };

  const Component = as as 'div';

  return (
    <Component
      ref={ref as React.Ref<HTMLDivElement>}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setTransform('')}
      style={transform ? { transform } : undefined}
      className={`tilt-3d ${className}`}
      {...(rest as React.HTMLAttributes<HTMLDivElement>)}
    >
      {children}
    </Component>
  );
}
