import { useState } from 'react';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
  fallbackLabel?: string;
}

/** Image with a clay fallback tile when the file is missing. */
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
        className={`flex flex-col items-center justify-center gap-gutter-xs bg-gradient-to-br from-light-surface-container to-light-surface-container-high dark:from-dark-surface-container dark:to-dark-surface-container-highest text-light-on-surface-variant dark:text-dark-on-surface-variant ${className}`}
      >
        <span
          className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary"
          aria-hidden="true"
        >
          {fallbackIcon}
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
