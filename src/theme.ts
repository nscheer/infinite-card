export type Theme = 'light' | 'dark';

/** Also read by the script in index.html, which sets the theme before the page is drawn. */
const KEY = 'infinite-card.theme';
const system = matchMedia('(prefers-color-scheme: dark)');
const systemTheme = (): Theme => (system.matches ? 'dark' : 'light');

export const getTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/**
 * Switch between light and dark. Only a choice that differs from the device's setting is
 * saved; switching back to that setting follows the device again.
 */
export function toggleTheme(): void {
  const next: Theme = getTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    if (next === systemTheme()) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // Storage unavailable (e.g. private mode): the choice still applies until reload.
  }
}

/** Call `fn` after the device's setting changed and the page followed it. */
export function followSystemTheme(fn: () => void): void {
  system.addEventListener('change', () => {
    try {
      if (localStorage.getItem(KEY)) return;
    } catch {
      // Nothing can be saved, so there is no saved choice to keep.
    }
    document.documentElement.dataset.theme = systemTheme();
    fn();
  });
}
