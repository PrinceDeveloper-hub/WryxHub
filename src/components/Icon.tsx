import React from 'react';

interface IconProps {
  name: string;
  size?: number;
  filled?: boolean;
  className?: string;
}

const base =
  'box-content inline-block h-[1em] w-[1em] overflow-hidden whitespace-nowrap align-middle font-material leading-none select-none antialiased [direction:ltr] [font-feature-settings:"liga"]';
const filledStyle = '[font-variation-settings:"FILL"_1]';

export const Icon: React.FC<IconProps> = ({
  name,
  size = 20,
  filled = false,
  className = '',
}) => {
  return (
    <span
      className={`${base} ${filled ? filledStyle : ''} ${className}`}
      style={{ fontSize: `${size}px` }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
};
