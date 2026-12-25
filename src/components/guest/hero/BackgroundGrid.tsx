/**
 * Hero-only subtle technical square grid that blends seamlessly into the global
 * deep-space cosmic universe (never fills opaque background, never renders on sub-pages).
 */
export function BackgroundGrid({
  withHeroGlow = false,
  className = '',
}: {
  withHeroGlow?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden z-0 ${className}`}
    >
      {/* Subtle dark-mode technical square grid blending smoothly into stars */}
      <div
        className="absolute inset-0 hidden dark:block"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255, 255, 255, 0.036) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.036) 1px, transparent 1px)',
          backgroundSize: '46px 46px',
          backgroundPosition: 'center top',
          maskImage:
            'radial-gradient(ellipse 88% 82% at 50% 42%, rgba(0,0,0,0.92) 20%, rgba(0,0,0,0.36) 62%, transparent 96%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 88% 82% at 50% 42%, rgba(0,0,0,0.92) 20%, rgba(0,0,0,0.36) 62%, transparent 96%)',
        }}
      />

      {/* Light-mode technical square grid (transparent so subtle cosmic particles stay visible) */}
      <div
        className="absolute inset-0 dark:hidden"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(17, 24, 39, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(17, 24, 39, 0.05) 1px, transparent 1px)',
          backgroundSize: '46px 46px',
          backgroundPosition: 'center top',
          maskImage:
            'radial-gradient(ellipse 88% 82% at 50% 42%, rgba(0,0,0,0.9) 20%, rgba(0,0,0,0.32) 64%, transparent 96%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 88% 82% at 50% 42%, rgba(0,0,0,0.9) 20%, rgba(0,0,0,0.32) 64%, transparent 96%)',
        }}
      />

      {withHeroGlow && (
        <div
          className="absolute hidden dark:block"
          style={{
            right: '6%',
            top: '14%',
            width: '560px',
            height: '520px',
            background:
              'radial-gradient(circle at 50% 50%, rgba(69, 201, 237, 0.08) 0%, transparent 70%)',
            filter: 'blur(42px)',
          }}
        />
      )}
    </div>
  );
}
