import React, { useEffect, useState } from 'react';
import { Icon } from './Icon';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackText?: string;
  fallbackIcon?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackText,
  fallbackIcon = 'image',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-gradient-to-br from-dark-primary-container/60 via-dark-surface-container-high to-dark-secondary-container/40 text-dark-on-surface select-none ${className}`}
      >
        {fallbackText ? (
          <span className="font-label text-label-sm font-semibold">{fallbackText}</span>
        ) : (
          <Icon name={fallbackIcon} size={24} className="text-dark-secondary" />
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
};
