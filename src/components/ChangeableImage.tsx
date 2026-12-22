import React from 'react';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';

interface ChangeableImageProps {
  src: string;
  alt: string;
  className?: string;
  wrapperClassName?: string;
  fallbackText?: string;
  fallbackIcon?: string;
  editLabel: string;
  buttonPosition?: 'bottom-right' | 'top-right' | 'bottom-left' | 'avatar';
  compact?: boolean;
  onEdit: () => void;
}

export const ChangeableImage: React.FC<ChangeableImageProps> = ({
  src,
  alt,
  className = '',
  wrapperClassName = '',
  fallbackText,
  fallbackIcon = 'image',
  editLabel,
  buttonPosition = 'bottom-right',
  compact = false,
  onEdit,
}) => {
  const positionClass =
    buttonPosition === 'avatar'
      ? 'bottom-0 right-0'
      : buttonPosition === 'top-right'
      ? 'top-2.5 right-2.5'
      : buttonPosition === 'bottom-left'
      ? 'bottom-2.5 left-2.5'
      : 'bottom-2.5 right-2.5';

  return (
    <div className={`relative group ${wrapperClassName}`}>
      <SafeImage
        src={src}
        alt={alt}
        fallbackText={fallbackText}
        fallbackIcon={fallbackIcon}
        className={className}
      />
      <button
        type="button"
        aria-label={editLabel}
        title={editLabel}
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
        className={`absolute ${positionClass} z-20 inline-flex items-center justify-center gap-1 rounded-xl bg-dark-surface-container-lowest/90 text-dark-on-surface hover:bg-dark-primary-container hover:text-dark-on-primary-container clay-pill border border-dark-outline-variant/50 opacity-85 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary transition-[opacity,background-color,color] duration-150 ${
          buttonPosition === 'avatar'
            ? 'w-7 h-7 rounded-full'
            : compact
            ? 'w-8 h-8'
            : 'px-2.5 py-1'
        }`}
      >
        <Icon name="photo_camera" size={buttonPosition === 'avatar' ? 14 : 15} />
        {!compact && buttonPosition !== 'avatar' && (
          <span className="font-label text-label-sm whitespace-nowrap">Change</span>
        )}
      </button>
    </div>
  );
};
