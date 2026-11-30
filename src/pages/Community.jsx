import React, { useEffect, useState } from 'react';
import { Flag, Heart, MessageCircle, Send, Trash2, Users } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { createComment, createPost, deleteComment, deletePost, likePost, listComments, listPosts } from '../services/community.js';
import { createReport } from '../services/reports.js';

const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const initials = (name) => String(name || 'L').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || '').join('');

export function Community({ user, courses = [] }) {
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [body, setBody] = useState('');
  const [courseId, setCourseId] = useState('');
  const [busy, setBusy] = useState(false);
  const [comments, setComments] = useState({});
  const [commentDraft, setCommentDraft] = useState({});
  const [reportTarget, setReportTarget] = useState(null);
  const [reason, setReason] = useState('inappropriate');
  const [reportDetails, setReportDetails] = useState('');

  const load = async (nextPage = 1, append = false) => {
    setBusy(true); setError('');
    try {
      const data = await listPosts({ page: nextPage, pageSize: 10, courseId });
      setPosts(previous => append ? [...previous, ...data.posts] : data.posts);
      setPage(data.page); setHasMore(data.hasMore); setTotal(data.total);
    } catch (failure) { setError(failure?.message || 'The community could not be loaded.'); }
    finally { setBusy(false); setLoading(false); }
  };

  useEffect(() => {
    let active = true;
    listPosts({ page: 1, pageSize: 10, courseId })
      .then(data => { if (active) { setPosts(data.posts); setPage(data.page); setHasMore(data.hasMore); setTotal(data.total); } })
      .catch(failure => { if (active) setError(failure?.message || 'The community could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId]);

  const publish = async (event) => {
    event.preventDefault();
    if (body.trim().length < 2) { setError('Write something first.'); return; }
    setBusy(true); setError('');
    try {
      const post = await createPost({ body: body.trim(), courseId });
      setPosts(previous => [post, ...previous]);
      setTotal(previous => previous + 1);
      setBody('');
    } catch (failure) { setError(failure?.message || 'Could not publish that post.'); }
    finally { setBusy(false); }
  };

  const toggleLike = async (post) => {
    try {
      const updated = await likePost(post.id);
      setPosts(previous => previous.map(item => item.id === post.id ? updated : item));
    } catch (failure) { setError(failure?.message || 'Could not update that like.'); }
  };

  const toggleComments = async (post) => {
    if (comments[post.id]) { setComments(previous => ({ ...previous, [post.id]: null })); return; }
    try {
      const list = await listComments(post.id);
      setComments(previous => ({ ...previous, [post.id]: list }));
    } catch (failure) { setError(failure?.message || 'Comments could not be loaded.'); }
  };

  const comment = async (event, post) => {
    event.preventDefault();
    const text = String(commentDraft[post.id] || '').trim();
    if (text.length < 2) return;
    try {
      const created = await createComment(post.id, text);
      setComments(previous => ({ ...previous, [post.id]: [...(previous[post.id] || []), created] }));
      setCommentDraft(previous => ({ ...previous, [post.id]: '' }));
      setPosts(previous => previous.map(item => item.id === post.id ? { ...item, commentCount: item.commentCount + 1 } : item));
    } catch (failure) { setError(failure?.message || 'Could not post that comment.'); }
  };

  const removePost = async (post) => {
    if (!window.confirm('Delete this post and its comments?')) return;
    try {
      await deletePost(post.id);
      setPosts(previous => previous.filter(item => item.id !== post.id));
      setTotal(previous => Math.max(0, previous - 1));
    } catch (failure) { setError(failure?.message || 'Could not delete that post.'); }
  };

  const removeComment = async (post, item) => {
    try {
      await deleteComment(post.id, item.id);
      setComments(previous => ({ ...previous, [post.id]: (previous[post.id] || []).filter(entry => entry.id !== item.id) }));
      setPosts(previous => previous.map(entry => entry.id === post.id ? { ...entry, commentCount: Math.max(0, entry.commentCount - 1) } : entry));
    } catch (failure) { setError(failure?.message || 'Could not delete that comment.'); }
  };

  const report = async (event) => {
    event.preventDefault();
    if (!reportTarget) return;
    setBusy(true); setError('');
    try {
      await createReport({ targetType: reportTarget.type, targetId: reportTarget.id, reason, details: reportDetails });
      setReportTarget(null); setReportDetails(''); setReason('inappropriate');
    } catch (failure) { setError(failure?.message || 'Could not send that report.'); }
    finally { setBusy(false); }
  };

  return <div className="community-page">
    <PageHeading eyebrow="LEARN TOGETHER" title="Community" subtitle="Share a win, ask for a study tip, or help someone past a tricky lesson." />
    {error && <div className="panel notice-error" role="alert">{error}</div>}
    <form className="panel community-composer" onSubmit={publish}>
      <div className="avatar avatar-small">{initials(user.name)}</div>
      <div className="community-composer-main">
        <textarea rows={3} maxLength={1000} value={body} onChange={event => setBody(event.target.value)} placeholder="What are you learning today?" aria-label="Write a community post"/>
        <div className="community-composer-row">
          <select aria-label="Attach a course" value={courseId} onChange={event => setCourseId(event.target.value)}>
            <option value="">General community</option>
            {courses.filter(course => course.status !== 'draft').map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
          <span className="community-count">{body.length}/1000</span>
          <button className="button button-primary" type="submit" disabled={busy || body.trim().length < 2}><Send size={14}/> Post</button>
        </div>
      </div>
    </form>

    <div className="community-toolbar"><span>{total} post{total === 1 ? '' : 's'}</span>{hasMore && <button className="text-button" type="button" onClick={() => load(page + 1, true)} disabled={busy}>Load more</button>}</div>
    {loading && <p className="review-empty">Loading the community…</p>}
    {!loading && !posts.length && !error && <div className="empty-state"><Users size={26}/><h3>Start the conversation</h3><p>Share what you are working on. The first post is yours.</p></div>}

    <div className="community-feed">{posts.map(post => <article className="panel community-post" key={post.id}>
      <header className="community-post-head">
        <div className="avatar avatar-small">{initials(post.author.name)}</div>
        <div><strong>{post.author.name}</strong><span>{when(post.createdAt)}{post.courseTitle ? ` · ${post.courseTitle}` : ''}</span></div>
        <div className="community-post-actions">
          <button type="button" className="text-button" onClick={() => setReportTarget({ type: 'post', id: post.id })} aria-label="Report post"><Flag size={14}/></button>
          {post.author.id === user.id && <button type="button" className="text-button" onClick={() => removePost(post)} aria-label="Delete post"><Trash2 size={14}/></button>}
        </div>
      </header>
      <p className="community-post-body">{post.body}</p>
      <div className="community-post-foot">
        <button type="button" className={`community-action ${post.liked ? 'liked' : ''}`} onClick={() => toggleLike(post)} aria-pressed={post.liked}><Heart size={15} fill={post.liked ? 'currentColor' : 'none'}/> {post.likes}</button>
        <button type="button" className="community-action" onClick={() => toggleComments(post)} aria-expanded={Boolean(comments[post.id])}><MessageCircle size={15}/> {post.commentCount}</button>
      </div>
      {comments[post.id] && <div className="community-comments">
        {comments[post.id].map(item => <div className="community-comment" key={item.id}><div className="avatar avatar-small">{initials(item.author.name)}</div><div><strong>{item.author.name}</strong><p>{item.body}</p></div>{item.author.id === user.id && <button type="button" className="text-button" onClick={() => removeComment(post, item)} aria-label="Delete comment"><Trash2 size={12}/></button>}</div>)}
        <form className="community-comment-form" onSubmit={event => comment(event, post)}>
          <input maxLength={600} aria-label="Write a comment" value={commentDraft[post.id] || ''} onChange={event => setCommentDraft(previous => ({ ...previous, [post.id]: event.target.value }))} placeholder="Add a helpful reply…"/>
          <button className="button button-secondary" type="submit" disabled={String(commentDraft[post.id] || '').trim().length < 2}>Reply</button>
        </form>
      </div>}
    </article>)}</div>

    {reportTarget && <div className="modal-scrim" role="presentation" onClick={() => setReportTarget(null)}>
      <form className="panel report-dialog" role="dialog" aria-labelledby="report-title" onClick={event => event.stopPropagation()} onSubmit={report}>
        <h2 id="report-title">Report content</h2>
        <p>Tell a teacher what is wrong. Reports are private.</p>
        <label className="review-label">Reason<select value={reason} onChange={event => setReason(event.target.value)}>
          <option value="spam">Spam</option><option value="harassment">Harassment</option><option value="misleading">Misleading</option><option value="inappropriate">Inappropriate</option><option value="other">Other</option>
        </select></label>
        <label className="review-label">Details <span>(optional)</span><textarea rows={3} maxLength={600} value={reportDetails} onChange={event => setReportDetails(event.target.value)} placeholder="What should the teacher know?"/></label>
        <div className="report-dialog-actions"><button type="button" className="button button-secondary" onClick={() => setReportTarget(null)}>Cancel</button><button type="submit" className="button button-primary" disabled={busy}>Send report</button></div>
      </form>
    </div>}
  </div>;
}
