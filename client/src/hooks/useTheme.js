import { useEffect, useState } from 'react';
import { currentTheme, setTheme, storedTheme, applyTheme } from '../utils/theme';

export default function useTheme() {
  const [theme, setState] = useState(currentTheme);
  useEffect(() => {
    const sync = () => setState(currentTheme());
    window.addEventListener('carecircle:theme-changed', sync);
    // Follow the device while nothing has been picked.
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystem = () => {
      if (!storedTheme()) {
        applyTheme(currentTheme());
        sync();
      }
    };
    mq.addEventListener('change', onSystem);
    return () => {
      window.removeEventListener('carecircle:theme-changed', sync);
      mq.removeEventListener('change', onSystem);
    };
  }, []);
  return [theme, (t) => setTheme(t)];
}
