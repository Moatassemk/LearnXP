import React from 'react';
import { Progress } from './Common.jsx';
import { calibrationSummary, masteryTopics } from '../utils/insights.js';

export function CalibrationPanel({ stats }) {
  const summary = calibrationSummary(stats);
  if (!summary.total) return null;
  return <section className="panel calibration-panel">
    <div className="section-header">
      <div><h2>How well do you know what you know?</h2><p>Accuracy on the {summary.total} quiz answers where you rated your confidence.</p></div>
    </div>
    <div className="calibration-grid">
      {summary.rows.map(row => <div className="calibration-row" key={row.key}>
        <span>{row.label}</span>
        <Progress value={row.accuracy ?? 0}/>
        <strong>{row.accuracy == null ? '—' : `${row.accuracy}%`}</strong>
        <small>{row.attempts} answer{row.attempts === 1 ? '' : 's'}</small>
      </div>)}
    </div>
    <p className="calibration-note">{summary.overconfident
      ? 'You are often certain and wrong — slow down on those questions and review the explanations.'
      : 'Your certainty matches your results well. Keep rating it honestly.'}</p>
  </section>;
}

export function MasteryMap({ mastery }) {
  const topics = masteryTopics(mastery);
  if (!topics.length) return null;
  return <section className="panel mastery-panel">
    <div className="section-header">
      <div><h2>Topic mastery</h2><p>Estimated by the server from every quiz answer you have given. Weakest first.</p></div>
    </div>
    <div className="mastery-grid">
      {topics.map(({ topic, percent, correct, attempts }) => <div key={topic} className={`mastery-cell ${percent < 50 ? 'mastery-low' : percent < 75 ? 'mastery-mid' : 'mastery-high'}`}>
        <strong>{topic}</strong>
        <span>{percent}%</span>
        <small>{correct} of {attempts} correct</small>
      </div>)}
    </div>
  </section>;
}
