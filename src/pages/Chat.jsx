import React, { useEffect, useRef, useState } from 'react';
import { MessagesSquare, Send } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { chatStreamUrl, listMessages, sendMessage } from '../services/chat.js';

const when = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const initials = (name) => String(name || 'L').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || '').join('');
const mergeMessages = (...lists) => {
  const byId = new Map();
  for (const message of lists.flat()) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
};

export function Chat({ user, courses = [] }) {
  const [room, setRoom] = useState('community');
  const [messages, setMessages] = useState([]);
  const [presence, setPresence] = useState(0);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    let active = true;
    listMessages(room, 1)
      .then(data => { if (active) setMessages(previous => mergeMessages(previous, data.messages)); })
      .catch(failure => { if (active) setError(failure?.message || 'Messages could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    const source = new EventSource(chatStreamUrl(room));
    source.addEventListener('message', event => {
      if (!active) return;
      try { const message = JSON.parse(event.data); setMessages(previous => mergeMessages(previous, [message])); } catch { /* ignore malformed frames */ }
    });
    source.addEventListener('presence', event => {
      if (active) { try { setPresence(JSON.parse(event.data).count); } catch { /* ignore */ } }
    });
    source.addEventListener('ready', event => {
      if (active) { try { setPresence(JSON.parse(event.data).presence); setError(''); } catch { /* ignore */ } }
    });
    source.onerror = () => { if (active) setError('Live updates are reconnecting…'); };
    return () => { active = false; source.close(); };
  }, [room]);

  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [messages]);

  const send = async (event) => {
    event.preventDefault();
    if (draft.trim().length < 1) return;
    setBusy(true); setError('');
    try {
      const message = await sendMessage(room, draft.trim());
      setMessages(previous => mergeMessages(previous, [message]));
      setDraft('');
    } catch (failure) { setError(failure?.message || 'Could not send that message.'); }
    finally { setBusy(false); }
  };

  const rooms = [{ id: 'community', title: 'Community' }, ...courses.filter(course => course.status !== 'draft').map(course => ({ id: course.id, title: course.title }))];
  const activeRoom = rooms.find(item => item.id === room);

  return <div className="chat-page">
    <PageHeading eyebrow="LIVE STUDY ROOM" title="Chat" subtitle="Talk through a lesson, share a quick win, or study alongside someone else." />
    <div className="chat-shell panel">
      <aside className="chat-rooms">
        <span className="eyebrow">ROOMS</span>
        {rooms.map(item => <button type="button" key={item.id} className={`chat-room ${room === item.id ? 'chat-room-active' : ''}`} onClick={() => { setLoading(true); setMessages([]); setError(''); setRoom(item.id); }}><MessagesSquare size={15}/><span>{item.title}</span></button>)}
      </aside>
      <section className="chat-main">
        <header className="chat-head"><div><strong>{activeRoom?.title || 'Chat'}</strong><span>{presence} online</span></div></header>
        {error && <p className="review-note review-note-error" role="alert">{error}</p>}
        {loading && <p className="review-empty">Loading messages…</p>}
        <div className="chat-messages" aria-live="polite">
          {!loading && !messages.length && <p className="review-empty">No messages yet. Say hello.</p>}
          {messages.map(message => <article className={`chat-message ${message.author.id === user.id ? 'chat-message-mine' : ''}`} key={message.id}>
            <div className="avatar avatar-small">{initials(message.author.name)}</div>
            <div><div className="chat-message-meta"><strong>{message.author.name}</strong><span>{when(message.createdAt)}</span></div><p>{message.body}</p></div>
          </article>)}
          <div ref={endRef}/>
        </div>
        <form className="chat-composer" onSubmit={send}>
          <input aria-label="Chat message" maxLength={1000} value={draft} onChange={event => setDraft(event.target.value)} placeholder={`Message ${activeRoom?.title || 'the room'}…`}/>
          <button type="submit" className="button button-primary" disabled={busy || !draft.trim()}><Send size={15}/> Send</button>
        </form>
      </section>
    </div>
  </div>;
}
