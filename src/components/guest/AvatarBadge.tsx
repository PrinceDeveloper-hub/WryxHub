interface AvatarBadgeProps {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const AVATAR_STYLES: Record<string, { initials: string; bg: string; fg: string }> = {
  'Member 1': { initials: 'TR', bg: '#B7F34A', fg: '#0E1204' },
  'Member 2': { initials: 'RI', bg: '#2A2C28', fg: '#EDEAE2' },
  'Member 3': { initials: 'AA', bg: '#3E6F00', fg: '#FBFAF7' },
};

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  sm: 'w-6 h-6 text-[11px]',
  md: 'w-8 h-8 text-[12px]',
  lg: 'w-12 h-12 text-[15px]',
  xl: 'w-16 h-16 text-[18px]',
};

export function AvatarBadge({ name, size = 'md', className = '' }: AvatarBadgeProps) {
  const style = AVATAR_STYLES[name] ?? {
    initials: name.slice(0, 2).toUpperCase() || 'WH',
    bg: '#2A2C28',
    fg: '#EDEAE2',
  };

  return (
    <span
      role="img"
      aria-label={name}
      style={{
        backgroundColor: style.bg,
        color: style.fg,
        fontFamily: 'var(--font-mono)',
      }}
      className={`inline-flex items-center justify-center rounded-full font-semibold leading-none tracking-tight shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {style.initials}
    </span>
  );
}
