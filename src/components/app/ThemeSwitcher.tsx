import { motion, useReducedMotion } from "framer-motion";
import { Monitor, Moon, Sun } from "lucide-react";
import { useId } from "react";
import { setThemeChoice, useThemeChoice, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/**
 * Segmented light / dark / system control. Theme-aware: it reads the same
 * tokens as the surface it sits on, so it works in both themes.
 */
export function ThemeSwitcher({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md";
}) {
  const active = useThemeChoice();
  const reduce = useReducedMotion();
  const groupId = useId();

  return (
    <div
      className={cn(
        "grid grid-cols-3 gap-1 rounded-xl border border-app-line bg-app-raised p-1",
        className,
      )}
      role="radiogroup"
      aria-label="Theme"
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = active === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setThemeChoice(value)}
            className={cn(
              "relative flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors",
              size === "sm" ? "px-2 py-1.5 text-[11px]" : "px-3 py-2 text-[12.5px]",
              selected ? "text-app-text" : "text-app-muted hover:text-app-text",
            )}
          >
            {selected && (
              <motion.span
                layoutId={`theme-pill-${groupId}`}
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 rounded-lg border border-app-accent/40 bg-app-accent/15"
              />
            )}
            <Icon size={size === "sm" ? 13 : 15} className="relative" aria-hidden="true" />
            <span className="relative">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
