import React from 'react';
import { Zap, Trophy, Award, TriangleAlert, Info, X, Sparkles } from 'lucide-react';

const ICONS = { xp: Zap, level: Sparkles, achievement: Trophy, course: Award, error: TriangleAlert, info: Info };

export function Toasts({ toasts, onDismiss }) {
  return <div className="toast-region" role="status" aria-live="polite" aria-atomic="false">
    {toasts.map(toast => {
      const Icon = ICONS[toast.kind] || Info;
      return <div className={`toast toast-${toast.kind}`} key={toast.id}><Icon size={16} aria-hidden="true"/><span>{toast.text}</span><button type="button" aria-label="Dismiss notification" onClick={() => onDismiss(toast.id)}><X size={14}/></button></div>;
    })}
  </div>;
}
