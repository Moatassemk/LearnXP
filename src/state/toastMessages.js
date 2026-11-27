// Maps progress events to toast messages. `achievementNotifications` (Settings) switches the celebratory ones off.
export function eventsToToasts(events, { achievementNotifications = true } = {}) {
  const toasts = [];
  for (const event of events) {
    if (event.type === 'xp') toasts.push({ kind: 'xp', text: `+${event.amount} XP` });
    else if (!achievementNotifications) continue;
    else if (event.type === 'level') toasts.push({ kind: 'level', text: `Level ${event.level} reached — ${event.name}!` });
    else if (event.type === 'achievement') toasts.push({ kind: 'achievement', text: `Achievement unlocked: ${event.title}` });
    else if (event.type === 'course') toasts.push({ kind: 'course', text: `Course completed: ${event.title} 🎉` });
  }
  return toasts;
}
