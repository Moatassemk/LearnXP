import React, { useMemo, useState } from 'react';
import { BookOpen, Copy, Eye, EyeOff, GraduationCap, Pencil, Plus, Search, Target, Trash2, Users } from 'lucide-react';
import { PageHeading, Progress, SimpleStat } from '../components/Common.jsx';
import { publishCourse, unpublishCourse, duplicateCourse, deleteCourse } from '../services/coursesApi.js';
import { insightsCsv } from '../utils/analyticsCsv.js';

const percent = (value) => `${value}%`;

export function Teach({ user, courses, loading, error, refresh, removeLocal, openBuilder, previewCourse, push }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All');
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  const mine = useMemo(() => courses.filter(course => course.instructorId === user.id), [courses, user.id]);
  const visible = useMemo(() => mine.filter(course => {
    const matchesStatus = status === 'All' || (status === 'Published' ? course.status === 'published' : status === 'Drafts' ? course.status !== 'published' : true);
    const text = `${course.title} ${course.category} ${course.description}`.toLowerCase();
    return matchesStatus && text.includes(query.trim().toLowerCase());
  }), [mine, query, status]);

  const published = mine.filter(course => course.status === 'published');
  const drafts = mine.filter(course => course.status !== 'published');
  const learners = published.reduce((sum, course) => sum + (course.stats?.enrolled || 0), 0);
  const scored = published.map(course => course.stats?.avgScore).filter(Number.isFinite);
  const avgScore = scored.length ? Math.round(scored.reduce((sum, value) => sum + value, 0) / scored.length) : null;

  const run = async (course, action, success) => {
    setBusyId(course.id);
    setNotice(null);
    try {
      const result = await action(course.id);
      await refresh({ quiet: true });
      if (success) setNotice({ type: 'ok', title: success, course: result });
      return result;
    } catch (problem) {
      setNotice({ type: 'error', title: problem?.message || 'That did not work. Please try again.', items: problem?.fields?.map(field => field.message) });
      return null;
    } finally { setBusyId(null); }
  };

  const exportInsights = (course) => {
    const blob = new Blob([insightsCsv(course, course.stats)], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(course.title || 'course').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').toLowerCase()}-insights.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const publish = (course) => run(course, publishCourse, `“${course.title || 'Untitled course'}” is now live for learners.`);
  const unpublish = (course) => run(course, unpublishCourse, `“${course.title}” is hidden from learners again. Their progress is kept.`);
  const duplicate = async (course) => {
    const copy = await run(course, duplicateCourse, `Created “${course.title || 'Untitled course'} (copy)”.`);
    if (copy) openBuilder(copy.id);
  };
  const remove = async (course) => {
    if (!window.confirm(`Delete “${course.title || 'Untitled course'}”? This cannot be undone. Learners who started it lose access.`)) return;
    setBusyId(course.id);
    try {
      await deleteCourse(course.id);
      removeLocal(course.id);
      await refresh({ quiet: true });
      setNotice({ type: 'ok', title: 'Course deleted.' });
      push?.({ kind: 'info', text: 'Course deleted.' });
    } catch (problem) {
      setNotice({ type: 'error', title: problem?.message || 'Could not delete that course.' });
    } finally { setBusyId(null); }
  };

  return <div className="teach-page">
    <PageHeading eyebrow="INSTRUCTOR STUDIO" title="Teach on LearnXP" subtitle="Design a course learners finish, then watch the numbers that prove it works.">
      <button className="button button-primary" onClick={() => openBuilder(null)}><Plus size={16}/> New course</button>
    </PageHeading>

    <div className="stats-grid profile-stats">
      <SimpleStat icon={BookOpen} label="Published courses" value={published.length}/>
      <SimpleStat icon={Pencil} label="Drafts in progress" value={drafts.length}/>
      <SimpleStat icon={Users} label="Learners enrolled" value={learners}/>
      <SimpleStat icon={Target} label="Average quiz score" value={avgScore == null ? '—' : percent(avgScore)}/>
    </div>

    {error && <div className="panel teach-notice notice-error" role="alert"><strong>Courses could not be loaded.</strong><p>{error}</p><button type="button" className="button button-secondary" onClick={() => refresh()}>Retry</button></div>}
    {notice && <div className={`panel teach-notice ${notice.type === 'error' ? 'notice-error' : ''}`} role={notice.type === 'error' ? 'alert' : 'status'}><strong>{notice.title}</strong>{notice.items?.length > 0 && <ul>{notice.items.map(item => <li key={item}>{item}</li>)}</ul>}</div>}

    <div className="teach-toolbar">
      <div className="teach-filters" role="group" aria-label="Filter courses">
        {['All', 'Published', 'Drafts'].map(value => <button type="button" key={value} className={`filter-pill ${status === value ? 'selected' : ''}`} onClick={() => setStatus(value)}>{value}{value === 'All' ? ` · ${mine.length}` : ''}</button>)}
      </div>
      <label className="teach-search"><Search size={15}/><input aria-label="Search your courses" placeholder="Search your courses…" value={query} onChange={event => setQuery(event.target.value)}/></label>
    </div>

    {loading && mine.length === 0 && <div className="teach-list">{[0, 1].map(index => <div className="panel teach-course teach-skeleton" key={index} aria-hidden="true"><span/><span/><span/></div>)}</div>}

    {!loading && mine.length === 0 && !error && <div className="empty-state">
      <GraduationCap size={28}/>
      <h3>Your first course starts here</h3>
      <p>Give it a title and a description, add a few short lessons, then three quiz questions. You can save a draft and publish when it is ready.</p>
      <button className="button button-primary" onClick={() => openBuilder(null)}><Plus size={15}/> Create your first course</button>
    </div>}

    {mine.length > 0 && visible.length === 0 && <div className="empty-state"><Search size={24}/><h3>No courses match that</h3><p>Try another search or switch the filter back to All.</p><button className="button button-secondary" onClick={() => { setQuery(''); setStatus('All'); }}>Clear filters</button></div>}

    <div className="teach-list">
      {visible.map(course => {
        const stats = course.stats;
        const busy = busyId === course.id;
        const ready = course.status === 'published';
        return <article className="panel teach-course" key={course.id}>
          <div className={`teach-color-bar ${course.color}`}/>
          <div className="teach-course-top">
            <div className="teach-course-title">
              <div className="course-meta"><span className="category-tag">{course.category.toUpperCase()}</span><span className="level-tag">{course.level}</span><span className={`status-pill ${ready ? 'status-live' : ''}`}>{ready ? 'Published' : 'Draft'}</span></div>
              <h3>{course.title || 'Untitled course'}</h3>
              <p>{course.lessons?.filter(lesson => lesson.title.trim()).length || 0} lessons · {course.quiz?.length || 0} quiz questions · {course.description ? 'described' : 'no description yet'}</p>
            </div>
            <div className="teach-actions">
              <button className="button button-secondary" onClick={() => openBuilder(course.id)} disabled={busy}><Pencil size={14}/> Edit</button>
              {ready && <button className="button button-secondary" onClick={() => previewCourse({ id: course.id })}><Eye size={14}/> View</button>}
              {ready
                ? <button className="button button-secondary" onClick={() => unpublish(course)} disabled={busy}><EyeOff size={14}/> Unpublish</button>
                : <button className="button button-primary" onClick={() => publish(course)} disabled={busy}>Publish</button>}
              <button className="button button-secondary" aria-label={`Duplicate ${course.title || 'course'}`} title="Duplicate" onClick={() => duplicate(course)} disabled={busy}><Copy size={14}/></button>
              <button className="icon-button" aria-label={`Delete ${course.title || 'course'}`} title="Delete" onClick={() => remove(course)} disabled={busy}><Trash2 size={15}/></button>
            </div>
          </div>

          {ready ? <div className="teach-stats">
            <div><span>Enrolled</span><strong>{stats?.enrolled ?? 0}</strong></div>
            <div><span>Completed</span><strong>{stats?.completed ?? 0}</strong></div>
            <div><span>Completion rate</span><strong>{stats?.completionRate ?? 0}%</strong></div>
            <div><span>Avg quiz score</span><strong>{stats?.avgScore == null ? '—' : `${stats.avgScore}%`}</strong></div>
            <div><span>Rating</span><strong>{course.rating?.count ? `${course.rating.average.toFixed(1)} ★` : '—'}</strong></div>
          </div> : <div className="teach-draft-progress">
            <span>{course.title.trim() ? 'Draft saved' : 'Untitled draft'}</span>
            <Progress value={course.description ? 45 : 20}/>
            <small>Publish when the checklist is green. Learners can’t see this yet.</small>
          </div>}

          {ready && <details className="teach-details"><summary>Learner insights</summary>
            <div className="teach-insights-actions"><button type="button" className="button button-secondary" onClick={() => exportInsights(course)} disabled={!stats?.enrolled}><Target size={14}/> Export CSV</button></div>
            {!stats?.enrolled ? <p className="teach-empty">No learners yet. Once someone enrols from the Courses page they will appear here.</p> : <div className="teach-insights">
              <div className="analytics-strip">
                <div><span>Active this week</span><strong>{stats.activeLearners ?? 0}</strong></div>
                <div><span>Average progress</span><strong>{stats.avgProgress ?? 0}%</strong></div>
                <div><span>Pass rate</span><strong>{stats.passRate ?? 0}%</strong></div>
                <div><span>Inactive 7+ days</span><strong>{stats.inactiveLearners ?? 0}</strong></div>
                <div><span>Not finished</span><strong>{stats.dropOffRate ?? 0}%</strong></div>
              </div>
              <div className="analytics-trend"><h4>Enrollments · last 14 days</h4><div className="trend-bars" role="img" aria-label={`Enrollments over the last 14 days; ${(stats.enrollmentTrend || []).reduce((sum, day) => sum + day.count, 0)} total`}>{(stats.enrollmentTrend || []).map(day => {
                const peak = Math.max(1, ...(stats.enrollmentTrend || []).map(item => item.count));
                return <span key={day.date} title={`${day.date}: ${day.count}`} style={{ height: `${Math.max(4, (day.count / peak) * 100)}%` }}/>;
              })}</div></div>
              {(stats.topicAccuracy || []).length > 0 && <div className="analytics-topics"><h4>Topic accuracy</h4>{stats.topicAccuracy.map(topic => <div className="teach-learner" key={topic.topic}><span>{topic.topic}</span><Progress value={topic.correctPct ?? 0}/><small>{topic.correctPct == null ? '—' : `${topic.correctPct}%`}</small></div>)}</div>}
              <div><h4>Learners</h4>{stats.learners.map(learner => <div className="teach-learner" key={learner.id}><span>{learner.name}{learner.done ? ' ✓' : ''}{learner.inactive && !learner.done ? ' · idle 7+ days' : ''}</span><Progress value={learner.percent}/><small>{learner.percent}%</small></div>)}</div>
              <div><h4>Quiz questions — % answered correctly</h4>{stats.questions.map((question, index) => <div className="teach-learner" key={index}><span title={question.question}>{index + 1}. {question.question.length > 46 ? `${question.question.slice(0, 46)}…` : question.question}</span><Progress value={question.correctPct ?? 0}/><small title={question.flag ? 'This question is not separating learners — check its wording or answer key.' : question.discrimination == null ? 'Needs at least five attempts for a discrimination score.' : `Discrimination ${question.discrimination}`}>{question.correctPct == null ? '—' : `${question.correctPct}%`}{question.flag ? ' ⚠' : ''}</small></div>)}</div>
            </div>}
          </details>}
        </article>;
      })}
    </div>
  </div>;
}
