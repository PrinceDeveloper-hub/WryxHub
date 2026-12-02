import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { toggleTheme, useTheme } from "@/lib/theme";

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useTheme();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      className={cn("theme-toggle", className)}
      onClick={toggleTheme}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={dark}
      title={dark ? "Light mode" : "Dark mode"}
    >
      <span className="theme-toggle-ico" aria-hidden="true">
        {dark ? (
          <Sun size={15} strokeWidth={1.7} />
        ) : (
          <Moon size={15} strokeWidth={1.7} />
        )}
      </span>
    </button>
  );
}
