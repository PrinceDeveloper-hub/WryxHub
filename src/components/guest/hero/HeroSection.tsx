import { useRef } from 'react';
import type { MotionSpeedMode, WorkstationConfigId } from '../../../three/core/types';
import { BackgroundGrid } from './BackgroundGrid';
import { HeroActions } from './HeroActions';
import { HeroContent } from './HeroContent';
import { KeyboardShortcuts } from './KeyboardShortcuts';
import { MeshTelemetry } from './MeshTelemetry';
import { SystemStatus } from './SystemStatus';

export interface HeroSectionProps {
  configId: WorkstationConfigId;
  motionSpeed: MotionSpeedMode;
  onStartZone: () => void;
  onExploreArsenal: () => void;
}

/**
 * Full-bleed hero sitting inside GuestLayout's continuous cosmic universe:
 * - Hero-only subtle technical square grid blending seamlessly into space
 * - Centered inner container (~1184px max width)
 * - 48% left content column | 52% right anchor for the persistent WebGL CommunicationCore
 * - Pointer drag on the right anchor rotates the 3D sphere without stealing page scroll
 */
export function HeroSection({
  onStartZone,
  onExploreArsenal,
}: HeroSectionProps) {
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    window.dispatchEvent(new CustomEvent('wryx:hero-core-drag', { detail: { dx, dy } }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <section
      id="hero"
      className="relative w-full flex items-start pt-[22px] pb-[36px] sm:pt-[30px] sm:pb-[48px] lg:pt-[42px] lg:pb-[64px]"
    >
      {/* Hero-only subtle technical grid blending into the global cosmic starfield */}
      <BackgroundGrid withHeroGlow={false} />

      <div className="relative z-10 w-full max-w-[1184px] mx-auto px-[20px] sm:px-[32px] grid grid-cols-1 lg:grid-cols-[48fr_52fr] gap-[32px] lg:gap-[20px] items-start">
        {/* LEFT COLUMN (48%) */}
        <div className="relative z-20 flex flex-col gap-[22px] items-start pointer-events-auto">
          <SystemStatus />
          <HeroContent />
          <HeroActions
            onStartZone={onStartZone}
            onExploreArsenal={onExploreArsenal}
          />
          <KeyboardShortcuts />
          <div className="w-full pt-[4px]">
            <MeshTelemetry />
          </div>
        </div>

        {/* RIGHT COLUMN (52%): Transparent DOM anchor tracked by the persistent CosmicEngine */}
        <div className="relative w-full h-[360px] sm:h-[460px] lg:h-[640px] flex items-center justify-center">
          <div
            data-hero-core-anchor
            role="img"
            aria-label="Interactive 3D futuristic communication network sphere"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-full cursor-grab active:cursor-grabbing select-none touch-pan-y"
          />
        </div>
      </div>
    </section>
  );
}
