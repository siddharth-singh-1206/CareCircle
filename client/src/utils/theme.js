// Light / dark mode. The choice is remembered; until someone picks, the app
// follows the device setting. index.html applies it before the first paint.
const KEY = 'carecircle_theme';

export const storedTheme = () => localStorage.getItem(KEY); // 'light' | 'dark' | null
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
export const currentTheme = () => storedTheme() || (systemDark() ? 'dark' : 'light');

export const applyTheme = (theme) => {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#EEF5F2');
};

export const setTheme = (theme) => {
  localStorage.setItem(KEY, theme);
  applyTheme(theme);
  window.dispatchEvent(new Event('carecircle:theme-changed'));
};
