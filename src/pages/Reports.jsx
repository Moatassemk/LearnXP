import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, ExternalLink, ShieldCheck, Trash2, X } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { listReports, removeReportedContent, resolveReport } from '../services/reports.js';
import { AdminUsers } from '../components/AdminUsers.jsx';

const labels = { course: 'Course', question: 'Question', answer: 'Answer', post: 'Post', comment: 'Comment' };

export function Reports({ go, admin = false, user }) {
  const [status, setStatus] = useState('open');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = async (next = status) => {
    setLoading(true); setError('');
    try { setItems(await listReports(next)); }
    catch (failure) { setError(failure?.message || 'Reports could not be loaded.'); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    let active = true;
    listReports(status)
      .then(items => { if (active) setItems(items); })
      .catch(failure => { if (active) setError(failure?.message || 'Reports could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status]);

  const act = async (report, action) => {
    setBusyId(report.id); setError('');
    try { await action(); await load(); }
    catch (failure) { setError(failure?.message || 'That moderation action failed.'); }
    finally { setBusyId(null); }
  };

  return <div className="reports-page">
    <PageHeading eyebrow="MODERATION" title={admin ? 'Platform moderation' : 'Reports'} subtitle={admin ? 'Review every flagged item across LearnXP and manage account access.' : 'Review flagged content in your courses and keep discussions useful and safe.'} />
    {admin && <AdminUsers currentUserId={user?.id}/>}
    <div className="teach-toolbar">
      <div className="teach-filters" role="group" aria-label="Report status">
        {['open', 'resolved', 'dismissed'].map(value => <button type="button" key={value} className={`filter-pill ${status === value ? 'selected' : ''}`} onClick={() => setStatus(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}
      </div>
      <button className="button button-secondary" type="button" onClick={() => load()} disabled={loading}>Refresh</button>
    </div>
    {error && <div className="panel notice-error" role="alert">{error}</div>}
    {loading && <p className="review-empty">Loading reports…</p>}
    {!loading && !items.length && !error && <div className="empty-state"><ShieldCheck size={28}/><h3>{status === 'open' ? 'Nothing needs review' : `No ${status} reports`}</h3><p>{status === 'open' ? 'Flagged posts, questions and answers from your courses will appear here.' : 'Try another status filter.'}</p></div>}
    <div className="report-list">{items.map(report => <article className="panel report-card" key={report.id}>
      <div className="report-card-icon"><AlertTriangle size={18}/></div>
      <div className="report-card-copy">
        <div className="report-card-head"><strong>{labels[report.targetType] || report.targetType}</strong><span className={`status-pill ${report.status === 'open' ? '' : 'status-live'}`}>{report.status}</span></div>
        <blockquote>{report.targetLabel || 'Content unavailable'}</blockquote>
        <p><strong>{report.reason}</strong>{report.details ? ` — ${report.details}` : ''}</p>
        <small>Reported by {report.reporter}{report.targetAuthor ? ` · Author: ${report.targetAuthor}` : ''}</small>
      </div>
      <div className="report-card-actions">
        {report.courseId && <button type="button" className="text-button" onClick={() => go('Course Details', { courseId: report.courseId })}>Open course <ExternalLink size={13}/></button>}
        {report.status === 'open' ? <>
          <button type="button" className="button button-secondary" disabled={busyId === report.id} onClick={() => act(report, () => resolveReport(report.id, 'dismissed'))}><X size={14}/> Dismiss</button>
          <button type="button" className="button button-secondary" disabled={busyId === report.id} onClick={() => act(report, () => resolveReport(report.id, 'resolved'))}><Check size={14}/> Resolve</button>
          {report.targetType !== 'course' && <button type="button" className="button button-secondary danger-button" disabled={busyId === report.id} onClick={() => { if (window.confirm('Remove this content permanently?')) act(report, () => removeReportedContent(report.id)); }}><Trash2 size={14}/> Remove content</button>}
        </> : <span className="report-closed">Reviewed</span>}
      </div>
    </article>)}</div>
  </div>;
}
