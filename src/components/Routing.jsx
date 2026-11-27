import React, { useEffect } from 'react';
import { SearchX } from 'lucide-react';

// Shown for addresses that match nothing (bad link, deleted course...). Uses the existing empty-state look.
export function NotFound({ title = 'Page not found', message = 'We couldn’t find what you were looking for. It may have been moved, unpublished or removed.', onHome }) {
  return <div className="empty-state" role="alert"><SearchX size={28}/><h3>{title}</h3><p>{message}</p><button className="button button-primary" onClick={onHome}>Go to dashboard</button></div>;
}

// Sends the learner somewhere else without adding a history entry (so Back doesn't bounce them here again).
export function Redirect({ to, navigate }) {
  useEffect(() => { navigate(to, { replace: true }); }, [to, navigate]);
  return null;
}
