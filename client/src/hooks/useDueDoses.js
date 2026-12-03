import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../services/api';

// How many of today's doses are still to give. Refreshed on each navigation and
// whenever a page announces that doses changed.
export default function useDueDoses(enabled) {
  const location = useLocation();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    const refresh = () =>
      api
        .get('/medications/schedule/today', { params: { date: new Date().toLocaleDateString('en-CA') } })
        .then((res) => {
          if (!cancelled) setCount((res.data.schedule || []).filter((d) => d.status === 'pending').length);
        })
        .catch(() => {
          if (!cancelled) setCount(0);
        });
    refresh();
    window.addEventListener('carecircle:doses-changed', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('carecircle:doses-changed', refresh);
    };
  }, [enabled, location.pathname]);
  return count;
}
