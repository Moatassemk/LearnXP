import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Repeat, Sparkles, X } from 'lucide-react';
import { Progress } from './Common.jsx';
import { answerReview, fetchReviewQueue } from '../services/insights.js';

// Today's spaced-repetition cards. The queue and the schedule come from the API; this only presents them.
export function ReviewQueue({ go }) {
  const [due, setDue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(-1);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchReviewQueue()
      .then(data => { if (active) setDue(data.due || []); })
      .catch(() => { if (active) setError(''); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading || error || !due.length) return null;
  const item = due[index];

  const check = async () => {
    if (selected < 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      setFeedback(await answerReview(item.id, selected));
    } catch (failure) {
      setError(failure?.message || 'Could not check that answer.');
    } finally { setBusy(false); }
  };

  return <section className="panel review-panel">
    <div className="section-header">
      <div>
        <div className="eyebrow"><Repeat size={13}/> SPACED REVIEW</div>
        <h2>{item ? 'Today’s review' : 'Reviews complete'}</h2>
        <p>{item ? `${item.courseTitle} · ${item.topic}` : 'You are caught up on everything the scheduler wanted you to revisit.'}</p>
      </div>
      {item && <span className="review-counter">{index + 1} of {due.length}</span>}
    </div>

    {item ? <>
      <Progress value={((index + (feedback ? 1 : 0)) / due.length) * 100}/>
      <h3 className="review-question">{item.question}</h3>
      <div className="quiz-options review-options" role="radiogroup" aria-label="Review answer options">
        {item.options.map((option, i) => {
          const isKey = Boolean(feedback) && feedback.correctIndex === i;
          const isWrong = Boolean(feedback) && feedback.correctIndex !== null && selected === i && i !== feedback.correctIndex;
          return <button key={i} type="button" role="radio" aria-checked={selected === i} onClick={() => !feedback && setSelected(i)} className={`quiz-option ${selected === i ? 'option-selected' : ''} ${isKey ? 'option-correct' : ''} ${isWrong ? 'option-wrong' : ''}`}>
            <span className="option-letter">{String.fromCharCode(65 + i)}</span>
            <span>{option}</span>
            {isKey ? <Check size={17}/> : isWrong ? <X size={17}/> : null}
          </button>;
        })}
      </div>
      {feedback && <div role="status" className={`answer-feedback ${feedback.correct ? 'feedback-good' : 'feedback-bad'}`}>
        {feedback.correct ? 'Correct! ' : 'Not quite. '}{feedback.explanation}
        <small className="review-next">Next review in {feedback.interval} day{feedback.interval === 1 ? '' : 's'}.</small>
      </div>}
      {error && <div role="alert" className="answer-feedback feedback-bad">{error}</div>}
      <div className="review-actions">
        <span className="quiz-hint"><Sparkles size={14}/> Reviews never change your XP or score.</span>
        <button className="button button-primary" disabled={(!feedback && selected < 0) || busy} onClick={feedback ? () => { setSelected(-1); setFeedback(null); setIndex(index + 1); } : check}>
          {busy ? 'Checking…' : feedback ? (index < due.length - 1 ? 'Next review' : 'Finish') : 'Check answer'} <ArrowRight size={16}/>
        </button>
      </div>
    </> : <div className="review-done">
      <Check size={20}/>
      <p>All {due.length} review{due.length === 1 ? '' : 's'} done. Come back tomorrow for the next one{due.length === 1 ? '' : 's'}.</p>
      <button className="button button-secondary" onClick={() => go('Courses')}>Keep learning</button>
    </div>}
  </section>;
}
