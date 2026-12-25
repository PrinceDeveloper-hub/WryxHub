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

  // Use saved theme if available; default to crisp Light Mode otherwise.
  const theme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : "light";

  // Apply theme to html element. The `dark` class drives the workspace and guest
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
    metaThemeColor.setAttribute("content", theme === "dark" ? "#090D12" : "#F4F6F9");
  }
};