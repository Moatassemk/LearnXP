import React, { useEffect, useState } from 'react';
import { Search, ShieldOff, ShieldCheck, UserRound } from 'lucide-react';
import { listAdminUsers, setUserSuspended } from '../services/admin.js';

export function AdminUsers({ currentUserId }) {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = async (value = search) => {
    setLoading(true); setError('');
    try { setUsers(await listAdminUsers(value)); }
    catch (failure) { setError(failure?.message || 'Accounts could not be loaded.'); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    let active = true;
    listAdminUsers('').then(data => { if (active) setUsers(data); })
      .catch(failure => { if (active) setError(failure?.message || 'Accounts could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const toggle = async (user) => {
    setBusyId(user.id); setError('');
    try {
      const updated = await setUserSuspended(user.id, !user.suspended);
      setUsers(previous => previous.map(item => item.id === updated.id ? { ...item, suspended: updated.suspended } : item));
    } catch (failure) { setError(failure?.message || 'That account could not be updated.'); }
    finally { setBusyId(null); }
  };

  return <section className="panel admin-users" aria-labelledby="admin-users-title">
    <div className="report-card-head"><div><span className="eyebrow">PLATFORM HEALTH</span><h2 id="admin-users-title">Accounts</h2></div><form className="admin-search" onSubmit={event => { event.preventDefault(); load(); }}><input aria-label="Search accounts" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name or email"/><button className="button button-secondary" type="submit" disabled={loading}><Search size={14}/> Search</button></form></div>
    {error && <div className="notice-error" role="alert">{error}</div>}
    {loading && <p className="review-empty">Loading accounts…</p>}
    {!loading && !users.length && <p className="review-empty">No accounts match that search.</p>}
    <div className="admin-user-list">{users.map(user => <div className="admin-user-row" key={user.id}>
      <div className="avatar avatar-small"><UserRound size={15}/></div>
      <div className="admin-user-copy"><strong>{user.name}</strong><span>{user.email}</span></div>
      <span className={`status-pill ${user.suspended ? 'status-danger' : 'status-live'}`}>{user.suspended ? 'Suspended' : user.role === 'admin' ? 'Moderator' : user.role}</span>
      <button type="button" className={`button button-secondary ${user.suspended ? '' : 'danger-button'}`} disabled={busyId === user.id || user.id === currentUserId} onClick={() => toggle(user)}>{user.suspended ? <><ShieldCheck size={14}/> Restore</> : <><ShieldOff size={14}/> Suspend</>}</button>
    </div>)}</div>
  </section>;
}
