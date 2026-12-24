// Shared auth styling classes using WryxHub dual dark/light tokens (`tokens.css`).
// Zero purple, zero hard-coded colors, sunken clay 20px inputs, 2px focus rings.
export const fieldGroup = 'flex flex-col gap-1.5';
export const fieldLabel = 'text-[13px] font-medium text-[var(--ink)]';
export const fieldInput =
  'auth-input w-full px-4 py-2.5 text-[14px] font-[var(--font-body)]';
export const fieldError = 'm-0 text-[13px] font-medium text-[var(--error-text)]';
export const authForm = 'flex flex-col gap-4';
export const authError =
  'm-0 clay-surface-sunken px-3.5 py-2.5 text-[13px] font-medium text-[var(--error-text)]';
export const solidButton =
  'auth-btn-primary inline-flex w-full items-center justify-center px-5 py-2.5 text-[14px] font-semibold disabled:opacity-60 disabled:cursor-not-allowed';
export const authDivider =
  'my-4 flex items-center gap-3 text-[11px] uppercase text-[var(--ink-3)] before:h-px before:flex-1 before:bg-[var(--line)] after:h-px after:flex-1 after:bg-[var(--line)]';
export const pwWrap = 'relative';
export const pwInput = 'pr-11';
export const pwToggle =
  'wryx-focus absolute top-1/2 right-2.5 inline-flex -translate-y-1/2 items-center justify-center rounded-full border-0 bg-transparent p-1 text-[var(--ink-3)] hover:text-[var(--ink)]';
