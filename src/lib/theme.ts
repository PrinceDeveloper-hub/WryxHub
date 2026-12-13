/**
 * Initialize theme before first render.
 * Applies the saved (or system) theme so React state and the document always agree
 * and no light frame flashes at dark-mode visitors.
 */
export const initTheme = () => {
  // Check for saved theme preference in localStorage
  const savedTheme = localStorage.getItem("freebuff-theme");

  // Check for preferred color scheme
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";

  // Use saved theme if available, otherwise use system preference
  const theme = savedTheme ? savedTheme : systemTheme;

  // Apply theme to html element
  const htmlElement = document.documentElement;
  htmlElement.setAttribute("data-theme", theme);

  // Update meta theme-color for mobile browsers
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", theme === "dark" ? "#0a0a0a" : "#ffffff");
  }
};