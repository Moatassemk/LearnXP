import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../services/notifications.js';

const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function Notifications({ go }) {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listNotifications()
      .then(data => { if (active) { setItems(data.notifications); setUnread(data.unread); } })
      .catch(() => { if (active) setError('Notifications could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const readOne = async (item) => {
    if (item.read) return;
    try {
      const data = await markNotificationRead(item.id);
      setItems(previous => previous.map(entry => entry.id === item.id ? data.notification : entry));
      setUnread(data.unread);
    } catch { setError('Could not mark that notification as read.'); }
  };

  const readAll = async () => {
    setBusy(true);
    try {
      await markAllNotificationsRead();
      setItems(previous => previous.map(entry => ({ ...entry, read: true })));
      setUnread(0);
    } catch { setError('Could not mark notifications as read.'); } finally { setBusy(false); }
  };

  return <>
    <PageHeading eyebrow="YOUR INBOX" title="Notifications" subtitle="Answers, assignments, completions and reminders from your LearnXP account.">
      {unread > 0 && <button className="button button-secondary" onClick={readAll} disabled={busy}><CheckCheck size={16}/> Mark all read</button>}
    </PageHeading>
    {error && <div className="panel notice-error" role="alert">{error}</div>}
    {loading && <p className="review-empty">Loading notifications…</p>}
    {!loading && !error && items.length === 0 && <div className="empty-state"><Bell size={28}/><h3>No notifications yet</h3><p>New answers, assignments and completions will appear here.</p><button className="button button-secondary" onClick={() => go('Courses')}>Explore courses</button></div>}
    <div className="notification-list">{items.map(item => <article className={`panel notification-row ${item.read ? '' : 'notification-unread'}`} key={item.id}>
      <span className="notification-dot" aria-hidden="true"/>
      <div className="notification-copy"><div className="notification-head"><strong>{item.title}</strong><span>{when(item.createdAt)}</span></div><p>{item.body}</p>
        <div className="notification-actions">{item.link && <a className="text-button" href={item.link} onClick={() => readOne(item)}>Open <ExternalLink size={13}/></a>}{!item.read && <button className="text-button" type="button" onClick={() => readOne(item)}>Mark read</button>}</div>
      </div>
    </article>)}</div>
  </>;
}
