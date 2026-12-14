// Tailwind utility strings shared by the auth pages. Keeping them in one place
// stops the two login pages from drifting apart.
export const fieldGroup = "flex flex-col gap-1.5";
export const fieldLabel = "text-label-md text-dark-on-surface-variant";
export const fieldInput =
  "w-full rounded-md border border-dark-outline-variant bg-dark-surface-container px-3.5 py-2.5 text-body-md text-dark-on-surface transition-[border-color,box-shadow] duration-150 placeholder:text-dark-outline focus:border-dark-primary focus:shadow-[0_0_0_3px_rgba(210,187,255,0.16)] focus:outline-none aria-[invalid=true]:border-dark-error";
export const fieldError = "m-0 text-body-sm text-dark-error";
export const authForm = "flex flex-col gap-gutter-lg";
export const authError =
  "m-0 rounded-md bg-dark-error-container px-3 py-2.5 text-body-sm text-dark-on-error-container";
export const solidButton =
  "inline-flex w-full items-center justify-center rounded-full border-0 bg-dark-primary-container px-5 py-[11px] font-label text-label-lg text-dark-on-primary-container transition-[filter] duration-150 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-primary";
export const authDivider =
  "my-gutter-lg flex items-center gap-gutter-md text-label-sm uppercase text-dark-outline before:h-px before:flex-1 before:bg-dark-outline/30 after:h-px after:flex-1 after:bg-dark-outline/30";
export const pwWrap = "relative";
export const pwInput = "pr-11";
export const pwToggle =
  "absolute top-1/2 right-2.5 inline-flex -translate-y-1/2 items-center justify-center border-0 bg-transparent p-1 text-dark-outline hover:text-dark-primary";
