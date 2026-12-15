import { useState } from 'react';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
  fallbackLabel?: string;
}

export function SmartImage({
  src,
  alt,
  className = '',
  fallbackIcon = 'neurology',
  fallbackLabel,
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#9d4edd]/20 via-[#3b82f6]/15 to-[#00f5d4]/20 text-light-primary [.study-theme-dark_&]:text-dark-tertiary border border-light-outline-variant [.study-theme-dark_&]:border-dark-outline-variant ${className}`}
      >
        <span className="material-symbols-outlined text-2xl" aria-hidden="true">
          {fallbackIcon}
        </span>
        {fallbackLabel ? (
          <span className="font-label text-label-sm px-2 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        ) : null}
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
