/**
 * Initialize theme before first render.
 * Applies the saved (or system) theme so React state and the document always agree
 * and no light frame flashes at dark-mode visitors.
 */
export const initTheme = () => {
  // The workspace key wins; `freebuff-theme` is the older mirror.
  let savedTheme: string | null = null;
  try {
    savedTheme = localStorage.getItem("wryxhub-theme") || localStorage.getItem("freebuff-theme");
  } catch {
    savedTheme = null;
  }

  // Check for preferred color scheme
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";

  // Use saved theme if available, otherwise use system preference
  const theme = savedTheme ? savedTheme : systemTheme;

  // Apply theme to html element. The `dark` class drives the guest pages'
  // dark: variants, so it must match `data-theme` before the first paint.
  const htmlElement = document.documentElement;
  htmlElement.setAttribute("data-theme", theme);
  htmlElement.classList.toggle("dark", theme === "dark");
  htmlElement.style.colorScheme = theme;
  try {
    localStorage.setItem("freebuff-theme", theme);
  } catch {
    // Storage can be unavailable; the class above still applies.
  }

  // Update meta theme-color for mobile browsers
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", theme === "dark" ? "#0a0a0a" : "#ffffff");
  }
};