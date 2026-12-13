/** The WryxHub wave mark, matching the public navigation logo. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="flex-shrink-0 drop-shadow-[0_6px_14px_rgba(63,124,255,0.4)]"
    >
      <circle cx="12" cy="12" r="12" fill="#5b7cf0" />
      <path
        d="M5 10.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0M5 14.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
