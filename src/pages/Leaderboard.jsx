import React, { useEffect, useState } from 'react';
import { Medal, Trophy } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { getLevelInfo } from '../utils/progress.js';
import { fetchLeaderboard } from '../services/leaderboard.js';

const initialsOf = (name = '') => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || '').join('') || '?';

export function Leaderboard({ currentUser }) {
  const [attempt, setAttempt] = useState(0);
  const [board, setBoard] = useState({ status: 'loading', rows: [] });
  const { status, rows } = board;

  useEffect(() => {
    let active = true;
    fetchLeaderboard()
      .then(list => { if (active) setBoard({ status: 'ready', rows: list }); })
      .catch(() => { if (active) setBoard({ status: 'error', rows: [] }); });
    return () => { active = false; };
  }, [attempt]);

  const retry = () => { setBoard({ status: 'loading', rows: [] }); setAttempt(n => n + 1); };

  return <>
    <PageHeading eyebrow="COMPETE & COMPARE" title="Leaderboard" subtitle="See how every LearnXP learner ranks by XP." />
    <section className="panel leaderboard-panel" aria-labelledby="leaderboard-title">
      <div className="section-header"><div><h2 id="leaderboard-title">Top learners</h2><p>Ranked by total XP, then lessons completed.</p></div><span className="path-step-count">{rows.length} {rows.length === 1 ? 'learner' : 'learners'}</span></div>
      {status === 'loading' && <p className="leaderboard-note" role="status">Loading the leaderboard…</p>}
      {status === 'error' && <div className="leaderboard-note" role="alert">Couldn’t load the leaderboard. Check your connection.<button type="button" className="button button-secondary" onClick={retry}>Retry</button></div>}
      {status === 'ready' && rows.length === 0 && <p className="leaderboard-note">No XP on the board yet — finish a lesson to be the first.</p>}
      {status === 'ready' && rows.length > 0 && <ol className="leaderboard-list">
        {rows.map((row, index) => {
          const isYou = row.id === currentUser?.id;
          return <li key={row.id} className={`leaderboard-row ${isYou ? 'leaderboard-you' : ''}`}>
            <span className={`leaderboard-rank ${index < 3 ? `rank-${index + 1}` : ''}`}>{index < 3 ? <Medal size={16}/> : index + 1}</span>
            <span className="avatar avatar-small">{initialsOf(row.name)}</span>
            <span className="leaderboard-name"><strong>{row.name}{isYou ? ' (you)' : ''}</strong><small>Level {getLevelInfo(row.xp).level} · {row.lessons} {row.lessons === 1 ? 'lesson' : 'lessons'} · {row.courses} {row.courses === 1 ? 'course' : 'courses'}</small></span>
            <span className="leaderboard-xp">{row.xp.toLocaleString()} XP</span>
          </li>;
        })}
      </ol>}
      <p className="leaderboard-note"><Trophy size={14}/> Ranks come from the LearnXP server: every account that has earned XP is included.</p>
    </section>
  </>;
}
