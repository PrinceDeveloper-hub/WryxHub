import { useState } from 'react';
import { Icon } from '../Icon';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
  fallbackLabel?: string;
}

/** Image with a clay fallback tile using SVG icons when the file is missing. */
export function SmartImage({
  src,
  alt,
  className = '',
  fallbackIcon = 'hub',
  fallbackLabel,
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-gutter-xs clay-surface-sunken ${className}`}
        style={{ color: 'var(--ink-2)' }}
      >
        <span style={{ color: 'var(--accent-text)' }}>
          <Icon name={fallbackIcon} size={28} />
        </span>
        {fallbackLabel && (
          <span className="font-label text-label-sm text-center px-2">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
