interface AvatarBadgeProps {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const AVATAR_STYLES: Record<string, { initials: string; bgFrom: string; bgTo: string }> = {
  'Member 1': { initials: 'TR', bgFrom: '#7C3AED', bgTo: '#4C1D95' },
  'Member 2': { initials: 'RI', bgFrom: '#03B5D3', bgTo: '#00687A' },
  'Member 3': { initials: 'AA', bgFrom: '#10B981', bgTo: '#005B3D' },
};

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  sm: 'w-6 h-6 text-[10px]',
  md: 'w-8 h-8 text-[11px]',
  lg: 'w-12 h-12 text-[15px]',
  xl: 'w-16 h-16 text-[18px]',
};

export function AvatarBadge({ name, size = 'md', className = '' }: AvatarBadgeProps) {
  const style = AVATAR_STYLES[name] ?? {
    initials: name.slice(0, 2).toUpperCase() || 'WH',
    bgFrom: '#7C3AED',
    bgTo: '#00687A',
  };

  return (
    <span
      role="img"
      aria-label={name}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${style.bgFrom}, ${style.bgTo})`,
        boxShadow:
          'inset 1.5px 1.5px 2px rgba(255,255,255,0.45), inset -2px -2px 4px rgba(9,13,31,0.35)',
      }}
      className={`inline-flex items-center justify-center rounded-full font-headline font-bold text-white tracking-tight shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {style.initials}
    </span>
  );
}
