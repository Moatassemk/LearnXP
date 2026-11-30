import React, { useEffect, useState } from 'react';
import { CalendarClock, Check, Copy, LogOut, Plus, Trash2, Users } from 'lucide-react';
import { PageHeading, Progress } from '../components/Common.jsx';
import { createCohort, deleteCohort, getCohort, joinCohort, leaveCohort, listCohorts, listMyCohorts, remindCohort, removeCohortMember, updateCohort } from '../services/cohorts.js';

const dateText = (value) => (value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'No due date');

export function Cohorts({ user, courses, go }) {
  const isTeacher = user.role === 'instructor';
  const options = courses.filter(course => course.status !== 'draft');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [courseId, setCourseId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [code, setCode] = useState('');
  const [managed, setManaged] = useState(null);
  const [roster, setRoster] = useState(null);
  const [editDue, setEditDue] = useState('');
  const [instructions, setInstructions] = useState('');

  const load = async () => {
    const data = await (isTeacher ? listCohorts() : listMyCohorts());
    setItems(data);
  };

  useEffect(() => {
    let active = true;
    (isTeacher ? listCohorts() : listMyCohorts())
      .then(data => { if (active) setItems(data); })
      .catch(() => { if (active) setError('Cohorts could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isTeacher]);

  const run = async (action, success) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await action();
      await load();
      setNotice(success);
    } catch (failure) {
      setError(failure?.message || 'That did not work. Please try again.');
    } finally { setBusy(false); }
  };

  const create = (event) => {
    event.preventDefault();
    const chosen = courseId || options[0]?.id;
    if (!chosen) { setError('Publish a course before creating a cohort.'); return; }
    run(async () => {
      await createCohort({ name: name.trim(), courseId: chosen, dueAt: dueAt || null });
      setName(''); setDueAt('');
    }, 'Cohort created. Share the join code with your class.');
  };

  const join = (event) => {
    event.preventDefault();
    run(async () => {
      await joinCohort(code.trim());
      setCode('');
    }, 'You joined the cohort.');
  };

  const openManage = async (cohort) => {
    if (managed === cohort.id) { setManaged(null); setRoster(null); return; }
    setManaged(cohort.id); setRoster(null); setError('');
    setEditDue(cohort.dueAt ? new Date(cohort.dueAt).toISOString().slice(0, 10) : '');
    setInstructions(cohort.instructions || '');
    try { setRoster(await getCohort(cohort.id)); }
    catch (failure) { setError(failure?.message || 'Could not load the roster.'); }
  };

  const saveCohort = async (event) => {
    event.preventDefault();
    if (!managed) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await updateCohort(managed, { dueAt: editDue || null, instructions });
      await load();
      setRoster(await getCohort(managed));
      setNotice('Cohort details saved.');
    } catch (failure) { setError(failure?.message || 'Could not save the cohort.'); } finally { setBusy(false); }
  };

  const removeMember = async (member) => {
    if (!window.confirm(`Remove ${member.name} from this cohort? Their course progress stays with their account.`)) return;
    setBusy(true); setError('');
    try {
      await removeCohortMember(managed, member.id);
      await load();
      setRoster(await getCohort(managed));
      setNotice(`${member.name} was removed from the cohort.`);
    } catch (failure) { setError(failure?.message || 'Could not remove that member.'); } finally { setBusy(false); }
  };

  const sendReminder = async () => {
    if (!managed) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await remindCohort(managed);
      setNotice(`Reminder sent to ${result.notified} learner${result.notified === 1 ? '' : 's'}.`);
    } catch (failure) { setError(failure?.message || 'Could not send the reminder.'); } finally { setBusy(false); }
  };

  return <>
    <PageHeading eyebrow="CLASS COHORTS" title={isTeacher ? 'Teach a group' : 'Your cohorts'}
      subtitle={isTeacher ? 'Assign a course to a group and follow how far the class gets.' : 'Join a class with the code your teacher gave you.'} />

    {error && <div className="panel notice-error" role="alert">{error}</div>}
    {notice && <div className="panel cohort-notice" role="status"><Check size={15}/>{notice}</div>}

    {isTeacher ? <form className="panel cohort-form" onSubmit={create}>
      <h2>New cohort</h2>
      <div className="cohort-form-row">
        <label className="review-label" htmlFor="cohort-name">Cohort name
          <input id="cohort-name" maxLength={60} value={name} onChange={event => setName(event.target.value)} placeholder="Autumn 2026" required/>
        </label>
        <label className="review-label" htmlFor="cohort-course">Course
          <select id="cohort-course" value={courseId || options[0]?.id || ''} onChange={event => setCourseId(event.target.value)}>
            {options.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
        </label>
        <label className="review-label" htmlFor="cohort-due">Due date <span>(optional)</span>
          <input id="cohort-due" type="date" value={dueAt} onChange={event => setDueAt(event.target.value)}/>
        </label>
        <button className="button button-primary" type="submit" disabled={busy || name.trim().length < 2}><Plus size={15}/> Create cohort</button>
      </div>
    </form> : <form className="panel cohort-form" onSubmit={join}>
      <h2>Join a cohort</h2>
      <div className="cohort-form-row">
        <label className="review-label" htmlFor="cohort-code">Join code
          <input id="cohort-code" maxLength={12} value={code} onChange={event => setCode(event.target.value.toUpperCase())} placeholder="ABC123"/>
        </label>
        <button className="button button-primary" type="submit" disabled={busy || !code.trim()}>Join cohort</button>
      </div>
    </form>}

    {loading && <p className="review-empty">Loading cohorts…</p>}
    {!loading && !items.length && <div className="empty-state"><Users size={26}/><h3>{isTeacher ? 'No cohorts yet' : 'You have not joined a cohort'}</h3><p>{isTeacher ? 'Create one above, then share its join code.' : 'Enter the code from your teacher to see your assignment here.'}</p></div>}

    <div className="cohort-list">
      {items.map(cohort => <article className="panel cohort-card" key={cohort.id}>
        <div className="cohort-head">
          <div><h3>{cohort.name}</h3><p>{cohort.courseTitle}</p></div>
          {isTeacher && <code className="cohort-code" title="Join code">{cohort.code}</code>}
        </div>
        <div className="cohort-meta">
          <span><CalendarClock size={14}/> {dateText(cohort.dueAt)}</span>
          {isTeacher
            ? <span><Users size={14}/> {cohort.members} learner{cohort.members === 1 ? '' : 's'} · {cohort.completed} finished</span>
            : <span>{cohort.teacher}</span>}
        </div>
        {isTeacher && <Progress value={cohort.completionRate}/>}
        {isTeacher && <div className="cohort-topics">
          <div className="cohort-topics-head"><span>Weakest topics</span><small>Group average, weakest first</small></div>
          {cohort.weakTopics?.length
            ? <div className="cohort-topic-list">{cohort.weakTopics.map(item => {
                const percent = Math.round(item.score * 100);
                return <div className="cohort-topic" key={item.topic}>
                  <span>{item.topic}</span>
                  <Progress value={percent}/>
                  <strong>{percent}%</strong>
                  <small>{item.learners} learners</small>
                </div>;
              })}</div>
            : <p className="cohort-topics-empty">No shared topic data yet. At least two learners need graded quiz answers.</p>}
        </div>}
        {cohort.instructions && <p className="cohort-instructions">{cohort.instructions}</p>}
        {isTeacher && managed === cohort.id && <div className="cohort-manage">
          {!roster ? <p className="review-empty">Loading roster…</p> : <>
            <form className="cohort-manage-form" onSubmit={saveCohort}>
              <label className="review-label" htmlFor={`due-${cohort.id}`}>Due date<input id={`due-${cohort.id}`} type="date" value={editDue} onChange={event => setEditDue(event.target.value)}/></label>
              <label className="review-label" htmlFor={`instructions-${cohort.id}`}>Instructions <span>(optional)</span><textarea id={`instructions-${cohort.id}`} rows={2} maxLength={500} value={instructions} onChange={event => setInstructions(event.target.value)} placeholder="What should the class focus on?"/></label>
              <div className="cohort-manage-actions"><button className="button button-primary" type="submit" disabled={busy}>Save details</button><button className="button button-secondary" type="button" onClick={sendReminder} disabled={busy}>Remind class</button></div>
            </form>
            <div className="cohort-roster"><div className="cohort-topics-head"><span>Roster</span><small>{roster.members.length} learner{roster.members.length === 1 ? '' : 's'}</small></div>
              {roster.members.length === 0 ? <p className="cohort-topics-empty">No one has joined with the code yet.</p> : <ul className="cohort-roster-list">{roster.members.map(member => <li key={member.id}><span>{member.name}<small> {member.email}</small></span>{member.completed ? <span className="enrolled-badge"><Check size={12}/> Completed</span> : <span className="cohort-member-state">In progress</span>}<button className="text-button" type="button" onClick={() => removeMember(member)} disabled={busy}>Remove</button></li>)}</ul>}
            </div>
          </>}
        </div>}
        <div className="cohort-actions">
          {isTeacher ? <>
            <button className="button button-secondary" type="button" onClick={() => navigator.clipboard?.writeText(cohort.code)}><Copy size={14}/> Copy code</button>
            <button className="button button-secondary" type="button" onClick={() => openManage(cohort)} disabled={busy}>{managed === cohort.id ? 'Close' : 'Manage'}</button>
            <button className="icon-button" type="button" aria-label={`Delete ${cohort.name}`} onClick={() => run(() => deleteCohort(cohort.id), 'Cohort deleted.')} disabled={busy}><Trash2 size={15}/></button>
          </> : <>
            {cohort.completed
              ? <span className="enrolled-badge"><Check size={13}/> Completed</span>
              : <button className="button button-primary" onClick={() => go('Course Details', { courseId: cohort.courseId })}>Open course</button>}
            <button className="text-button" type="button" onClick={() => run(() => leaveCohort(cohort.id), 'You left the cohort.')} disabled={busy}><LogOut size={14}/> Leave</button>
          </>}
        </div>
      </article>)}
    </div>
  </>;
}
