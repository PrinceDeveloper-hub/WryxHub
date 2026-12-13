import { cn } from "@/lib/utils";
import type { MemberStatus } from "./memberData";

const STATUS_COLOR: Record<MemberStatus, string> = {
  online: "bg-emerald-400",
  idle: "bg-amber-400",
  dnd: "bg-rose-500",
  offline: "bg-slate-500",
};

const SIZES = {
  xs: "h-7 w-7 text-[10px]",
  sm: "h-8 w-8 text-[11px]",
  md: "h-9 w-9 text-[12px]",
  lg: "h-12 w-12 text-sm",
} as const;

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function hueOf(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}

export function InitialsAvatar({
  name,
  status,
  size = "md",
  className,
}: {
  name: string;
  status?: MemberStatus;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const hue = hueOf(name);

  return (
    <span className={cn("relative inline-flex flex-shrink-0", className)}>
      <span
        className={cn(
          "grid place-items-center rounded-full font-semibold tracking-wide text-white/95 shadow-[0_10px_20px_-14px_rgba(0,0,0,0.9)]",
          SIZES[size],
        )}
        style={{
          backgroundImage: `linear-gradient(140deg, hsl(${hue} 68% 48%), hsl(${(hue + 42) % 360} 72% 32%))`,
        }}
        aria-hidden="true"
      >
        {initials(name)}
      </span>
      {status ? (
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-app-panel",
            STATUS_COLOR[status],
          )}
          title={status}
        />
      ) : null}
    </span>
  );
}

export { STATUS_COLOR };
