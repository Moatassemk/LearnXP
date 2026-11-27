import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_TOASTS = 3;

export function useToasts() {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    window.clearTimeout(timers.current.get(id)); timers.current.delete(id);
    setToasts(list => list.filter(toast => toast.id !== id));
  }, []);

  const push = useCallback((toast) => {
    nextId.current += 1; const id = nextId.current;
    setToasts(list => {
      const next = [...list, { ...toast, id }];
      while (next.length > MAX_TOASTS) {                              // make room by dropping the oldest happy message; warnings stay
        const evict = next.findIndex(item => item.kind !== 'error');
        next.splice(evict === -1 ? 0 : evict, 1);
      }
      return next;
    });
    timers.current.set(id, window.setTimeout(() => dismiss(id), toast.duration ?? 4200));
  }, [dismiss]);

  useEffect(() => { const active = timers.current; return () => active.forEach(timer => window.clearTimeout(timer)); }, []);
  return { toasts, push, dismiss };
}
