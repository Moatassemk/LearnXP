import React, { useEffect, useState } from 'react';
import { BookOpen, Trophy, Target, Flame, PencilLine, Check, X, History } from 'lucide-react';
import { PageHeading, Progress, SimpleStat } from '../components/Common.jsx';
import { Achievements } from './Achievements.jsx';
import { getStreak } from '../utils/progress.js';
import { listQuizAttempts } from '../services/coursesApi.js';

export function Profile({ isInstructor = false, user = { name: 'Learner', email: '' }, onUpdateProfile = () => {}, xp = 0, levelInfo = { level: 1, name: 'Starter', needed: 500, progress: 0, nextTarget: 500 }, completedLessons = 0, completedQuizzes = 0, completedCourses = 0, earned = {}, activityDates = [], frozenDates = [] }) {
  const streak = getStreak([...activityDates, ...frozenDates]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name || '');
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    listQuizAttempts().then(items => { if (active) setAttempts(items); }).catch(() => { if (active) setAttempts([]); });
    return () => { active = false; };
  }, []);

  const startEditing = () => { setName(user.name || ''); setError(''); setEditing(true); };
  const saveProfile = async (event) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) { setError('Name must contain at least 2 characters.'); return; }
    setSaving(true);
    try { await onUpdateProfile({ name: cleanName }); setEditing(false); setError(''); }
    catch (failure) { setError(failure?.message || 'Could not save your profile.'); }
    finally { setSaving(false); }
  };
  const initials = (user.name || 'Learner').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || '').join('');

  return <>
    <PageHeading eyebrow="YOUR LEARNING IDENTITY" title="My profile" subtitle="Your personal details and learning progress, all in one place." />
    <div className="panel profile-hero">
      <div className="avatar avatar-large">{initials}</div>
      <div className="profile-hero-copy"><h2>{user.name} {user.emailVerified && <span className="verified" aria-label="Email verified" title="Email verified"><Check size={10} /></span>}</h2><p>{user.email || 'LearnXP member'} · {isInstructor ? 'Instructor profile' : 'Personal learning profile'}</p><span className="profile-level"><Trophy size={14}/> Level {levelInfo.level} · {levelInfo.name}</span></div>
      <button className="button button-secondary" onClick={startEditing}><PencilLine size={15}/> Edit profile</button>
    </div>

    {editing && <form className="panel profile-edit-panel" onSubmit={saveProfile}>
      <div className="profile-edit-heading"><div><h2>Edit your profile</h2><p>You can update your display name. Your login email stays the same.</p></div><button type="button" className="icon-button" aria-label="Cancel editing" onClick={() => setEditing(false)}><X size={17}/></button></div>
      <label className="profile-edit-label">Display name<input value={name} onChange={event => setName(event.target.value)} autoFocus maxLength={60} placeholder="Your name" /></label>
      {error && <p className="profile-edit-error" role="alert">{error}</p>}
      <div className="profile-edit-actions"><button type="button" className="button button-secondary" onClick={() => setEditing(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
    </form>}

    <div className="panel profile-level-panel"><div className="level-panel-top"><div><span className="eyebrow">YOUR NEXT MILESTONE</span><h2>Level {levelInfo.level} <span>· {levelInfo.name}</span></h2><p>{levelInfo.needed} XP to reach Level {levelInfo.level + 1}</p></div><div className="level-emblem"><Trophy size={28}/></div></div><Progress value={levelInfo.progress}/><div className="level-progress-foot"><span>{xp.toLocaleString()} XP earned</span><strong>{levelInfo.nextTarget.toLocaleString()} XP target</strong></div></div>
    <div className="stats-grid profile-stats"><SimpleStat icon={BookOpen} label="Lessons completed" value={completedLessons}/><SimpleStat icon={Target} label="Quizzes passed" value={completedQuizzes}/><SimpleStat icon={Trophy} label="Courses completed" value={completedCourses}/><SimpleStat icon={Flame} label={streak > 0 ? `Total XP · ${streak}-day streak` : 'Total XP'} value={xp.toLocaleString()}/></div>
    {attempts.length > 0 && <section className="panel attempt-panel" aria-labelledby="attempts-title">
      <div className="section-header"><div><div className="eyebrow">YOUR QUIZ HISTORY</div><h2 id="attempts-title">Recent attempts</h2><p>Every graded attempt, with the answers you chose.</p></div><History size={18}/></div>
      <div className="attempt-list">{attempts.map(attempt => <details className="attempt-row" key={attempt.id}>
        <summary><strong>{attempt.courseTitle}</strong><span className={`attempt-result ${attempt.passed ? 'attempt-passed' : 'attempt-failed'}`}>{attempt.score}/{attempt.total} · {attempt.passed ? 'Passed' : 'Not passed'}</span><span className="attempt-date">{new Date(attempt.submittedAt).toLocaleDateString()}</span></summary>
        <ul className="attempt-review">{attempt.answerReview.map((answer, index) => <li key={`${attempt.id}-${index}`} className={answer.isCorrect ? 'attempt-correct' : 'attempt-wrong'}>
          <span>{answer.isCorrect ? '✓' : '×'}</span><div><strong>{answer.question}</strong><p>{answer.explanation}</p></div>
        </li>)}</ul>
      </details>)}</div>
    </section>}
    <Achievements compact earned={earned} stats={{ completedLessons, completedQuizzes, completedCourses, xp }}/>
  </>;
}
