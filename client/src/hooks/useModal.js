import { useEffect, useRef } from 'react';

// Shared behaviour for every popup form: Escape closes it, the page behind
// stops scrolling, and focus returns to whatever opened it.
export default function useModal(open, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const onKey = (e) => {
      // A confirm dialog on top handles its own Escape first.
      if (e.key === 'Escape' && !document.querySelector('[role="alertdialog"]')) closeRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
    };
  }, [open]);
}
