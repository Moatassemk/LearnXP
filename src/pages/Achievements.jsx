import React from 'react';
import { CheckCircle2, LockKeyhole, Sparkles, Trophy } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { MILESTONES as milestones } from '../data/achievements.js';

export function Achievements({ compact = false, earned = {}, stats = {} }) {
  const getProgress = (item) => {
    switch (item.metric) {
      case 'lesson': return Math.min(stats.completedLessons || 0, item.goal);
      case 'lessons': return Math.min(stats.completedLessons || 0, item.goal);
      case 'quiz': return Math.min(stats.completedQuizzes || 0, item.goal);
      case 'xp': return Math.min(stats.xp || 0, item.goal);
      case 'course': return Math.min(stats.completedCourses || 0, item.goal);
      default: return Math.min((stats.completedLessons || 0) + (stats.completedQuizzes || 0), item.goal);
    }
  };
  const unlockedCount = milestones.filter(item => Boolean(earned[item.key])).length;
  return <>
    <PageHeading eyebrow="YOUR MILESTONES" title={compact ? 'Achievements' : 'Your achievements'} subtitle="Small wins add up. Keep learning to unlock every milestone." />
    <section className="achievement-summary panel">
      <div className="achievement-summary-icon"><Trophy size={22} /></div>
      <div className="achievement-summary-copy"><strong>{unlockedCount} of {milestones.length} unlocked</strong><span>Your learning journey, one milestone at a time.</span></div>
      <div className="achievement-summary-track"><div style={{ width: `${(unlockedCount / milestones.length) * 100}%` }} /></div>
      <strong className="achievement-summary-percent">{Math.round((unlockedCount / milestones.length) * 100)}%</strong>
    </section>
    <div className="achievement-grid">{milestones.map(item => {
      const unlocked = Boolean(earned[item.key]);
      const progress = getProgress(item);
      return <article className={`panel achievement-card ${!unlocked ? 'achievement-locked' : ''}`} key={item.key}>
        <div className={`achievement-icon ${item.color}`}>{unlocked ? item.icon : <LockKeyhole size={20} />}</div>
        <div className="achievement-copy"><div className="achievement-title-row"><h3>{item.title}</h3>{unlocked && <CheckCircle2 size={15} />}</div><p>{item.detail}</p>
          {!unlocked && <div className="achievement-progress"><div><span style={{ width: `${Math.min(100, (progress / item.goal) * 100)}%` }} /></div><small>{progress} / {item.goal} {item.metric === 'xp' ? 'XP' : item.metric === 'lessons' || item.metric === 'lesson' ? 'lessons' : item.metric === 'quiz' ? 'quizzes' : item.metric === 'course' ? 'courses' : 'activities'}</small></div>}
        </div>
        <span className={`achievement-status ${unlocked ? 'unlocked-status' : 'locked-status'}`}>{unlocked ? 'Unlocked' : 'In progress'}</span>
      </article>;
    })}</div>
    <p className="achievement-footnote"><Sparkles size={14} /> Achievements update automatically as you learn and earn XP.</p>
  </>;
}
