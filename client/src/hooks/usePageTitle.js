import { useEffect } from 'react';

// Each page names itself in the browser tab, history and screen readers,
// e.g. "Medicines – CareCircle".
export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} – CareCircle` : 'CareCircle';
  }, [title]);
}
