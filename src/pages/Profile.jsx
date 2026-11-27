import React, { useState } from 'react';
import { BookOpen, Trophy, Target, Flame, PencilLine, Check, X } from 'lucide-react';
import { PageHeading, Progress, SimpleStat } from '../components/Common.jsx';
import { Achievements } from './Achievements.jsx';
import { getStreak } from '../utils/progress.js';

export function Profile({ isInstructor = false, user = { name: 'Learner', email: '' }, onUpdateProfile = () => {}, xp = 0, levelInfo = { level: 1, name: 'Starter', needed: 500, progress: 0, nextTarget: 500 }, completedLessons = 0, completedQuizzes = 0, completedCourses = 0, earned = {}, activityDates = [] }) {
  const streak = getStreak(activityDates);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name || '');
  const [error, setError] = useState('');

  const startEditing = () => { setName(user.name || ''); setError(''); setEditing(true); };
  const saveProfile = (event) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) { setError('Name must contain at least 2 characters.'); return; }
    onUpdateProfile({ name: cleanName });
    setEditing(false);
    setError('');
  };
  const initials = (user.name || 'Learner').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || '').join('');

  return <>
    <PageHeading eyebrow="YOUR LEARNING IDENTITY" title="My profile" subtitle="Your personal details and learning progress, all in one place." />
    <div className="panel profile-hero">
      <div className="avatar avatar-large">{initials}</div>
      <div className="profile-hero-copy"><h2>{user.name} <span className="verified"><Check size={10} /></span></h2><p>{user.email || 'LearnXP member'} · {isInstructor ? 'Instructor profile' : 'Personal learning profile'}</p><span className="profile-level"><Trophy size={14}/> Level {levelInfo.level} · {levelInfo.name}</span></div>
      <button className="button button-secondary" onClick={startEditing}><PencilLine size={15}/> Edit profile</button>
    </div>

    {editing && <form className="panel profile-edit-panel" onSubmit={saveProfile}>
      <div className="profile-edit-heading"><div><h2>Edit your profile</h2><p>You can update your display name. Your login email stays the same.</p></div><button type="button" className="icon-button" aria-label="Cancel editing" onClick={() => setEditing(false)}><X size={17}/></button></div>
      <label className="profile-edit-label">Display name<input value={name} onChange={event => setName(event.target.value)} autoFocus maxLength={60} placeholder="Your name" /></label>
      {error && <p className="profile-edit-error" role="alert">{error}</p>}
      <div className="profile-edit-actions"><button type="button" className="button button-secondary" onClick={() => setEditing(false)}>Cancel</button><button type="submit" className="button button-primary">Save changes</button></div>
    </form>}

    <div className="panel profile-level-panel"><div className="level-panel-top"><div><span className="eyebrow">YOUR NEXT MILESTONE</span><h2>Level {levelInfo.level} <span>· {levelInfo.name}</span></h2><p>{levelInfo.needed} XP to reach Level {levelInfo.level + 1}</p></div><div className="level-emblem"><Trophy size={28}/></div></div><Progress value={levelInfo.progress}/><div className="level-progress-foot"><span>{xp.toLocaleString()} XP earned</span><strong>{levelInfo.nextTarget.toLocaleString()} XP target</strong></div></div>
    <div className="stats-grid profile-stats"><SimpleStat icon={BookOpen} label="Lessons completed" value={completedLessons}/><SimpleStat icon={Target} label="Quizzes passed" value={completedQuizzes}/><SimpleStat icon={Trophy} label="Courses completed" value={completedCourses}/><SimpleStat icon={Flame} label={streak > 0 ? `Total XP · ${streak}-day streak` : 'Total XP'} value={xp.toLocaleString()}/></div>
    <Achievements compact earned={earned}/>
  </>;
}
