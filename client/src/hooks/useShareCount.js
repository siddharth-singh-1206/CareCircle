import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../services/api';

// Doctor: requests waiting for an answer. Family: shares that are active or
// waiting for a doctor. Refreshed on navigation and when a page says shares changed.
export default function useShareCount(user) {
  const location = useLocation();
  const [count, setCount] = useState(0);
  const isDoctor = user?.role === 'doctor';
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    const refresh = () =>
      (isDoctor ? api.get('/shares/doctor/all-requests') : api.get('/shares'))
        .then((res) => {
          if (cancelled) return;
          const now = new Date();
          const list = isDoctor ? res.data.requests || [] : res.data.grants || [];
          const wanted = isDoctor ? ['pending'] : ['pending', 'active'];
          setCount(list.filter((g) => wanted.includes(g.status) && new Date(g.expiresAt) > now).length);
        })
        .catch(() => {
          if (!cancelled) setCount(0);
        });
    refresh();
    window.addEventListener('carecircle:shares-changed', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('carecircle:shares-changed', refresh);
    };
  }, [user, isDoctor, location.pathname, location.search]);
  return count;
}
