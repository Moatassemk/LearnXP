import React, { useState } from 'react';
import { ArrowRight, Check, RotateCcw, Sparkles, X, Zap } from 'lucide-react';
import { Progress } from '../components/Common.jsx';
import { getContent } from '../data/courseContent.js';
import { reviewQuizAnswer } from '../services/coursesApi.js';

// The questions the learner got wrong on their last attempt, in the same order the quiz asked them. The answer key
// still never reaches the browser: each check asks the API, which is also why practice cannot award itself XP.
// Missed questions, weakest topic first. The mastery scores come from the server, so practice follows the same
// picture of the learner the dashboard shows.
export function practiceQuestions(course, progress, mastery = {}) {
  const answers = progress.lastAnswers?.[course.quizId] || [];
  const scoreOf = (topic) => (Number.isFinite(mastery?.[topic]?.score) ? mastery[topic].score : 0.5);
  return getContent(course).quiz
    .map((question, index) => ({ ...question, id: question.id || `${course.id}-q${index + 1}`, wasWrong: answers[index] === false }))
    .filter(question => question.wasWrong)
    .sort((a, b) => scoreOf(a.topic) - scoreOf(b.topic));
}

export function Practice({ course, progress, go }) {
  const missed = practiceQuestions(course, progress, progress.topicMastery);
  const attempted = (progress.lastAnswers?.[course.quizId] || []).length > 0;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(-1);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rightFirstTime, setRightFirstTime] = useState(0);
  const [done, setDone] = useState(false);

  const backToCourse = <button className="button button-secondary" onClick={() => go('Course Details', { courseId: course.id })}>Back to course</button>;

  if (!attempted) return <div className="quiz-wrap"><div className="quiz-card panel">
    <h1>Practice starts after the quiz</h1>
    <p className="quiz-description">Take the final quiz once. Practice then focuses on the questions you missed, with the explanation for each one.</p>
    <div className="result-actions"><button className="button button-primary" onClick={() => go('Quiz', { courseId: course.id })}>Take the quiz <ArrowRight size={16}/></button>{backToCourse}</div>
  </div></div>;

  if (missed.length === 0) return <div className="quiz-wrap"><div className="quiz-card panel">
    <h1>Nothing to practise 🎉</h1>
    <p className="quiz-description">You answered every question correctly last time. Retake the quiz if you want a fresh challenge.</p>
    <div className="result-actions"><button className="button button-secondary" onClick={() => go('Quiz', { courseId: course.id })}><RotateCcw size={15}/> Retake the quiz</button>{backToCourse}</div>
  </div></div>;

  const current = missed[index];
  // Empty options are dropped from view, so the display position and the stored option index can differ.
  const toServerIndex = (choice) => (Number.isInteger(choice) && choice >= 0 ? (current.optionIndexes?.[choice] ?? choice) : null);
  const toDisplayIndex = (serverIndex) => (current.optionIndexes ? current.optionIndexes.indexOf(serverIndex) : serverIndex);

  const check = async () => {
    if (selected < 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await reviewQuizAnswer(course.id, current.id, toServerIndex(selected));
      setFeedback({ correct: Boolean(result.correct), correctIndex: toDisplayIndex(result.correctIndex), explanation: result.explanation || '' });
      if (result.correct) setRightFirstTime(value => value + 1);
    } catch (failure) {
      setError(failure?.message || 'Could not check that answer. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (index < missed.length - 1) {
      setIndex(index + 1); setSelected(-1); setFeedback(null); setError('');
    } else {
      setDone(true);
    }
  };

  if (done) return <div className="quiz-wrap"><div className="quiz-card panel practice-summary">
    <div className="result-confetti">✨</div>
    <h1>Review complete</h1>
    <p className="quiz-description">You worked through {missed.length} question{missed.length === 1 ? '' : 's'} you had missed. Getting {rightFirstTime} of {missed.length} right on the first try.</p>
    <div className="result-actions">
      <button className="button button-secondary" onClick={() => go('Quiz', { courseId: course.id })}><RotateCcw size={15}/> Retake the quiz</button>
      <button className="button button-primary" onClick={() => go('Course Details', { courseId: course.id })}>Back to course <ArrowRight size={16}/></button>
    </div>
  </div></div>;

  return <div className="quiz-wrap">
    <div className="quiz-header">
      <button className="back-link" onClick={() => go('Course Details', { courseId: course.id })}>← Back to course</button>
      <span className="quiz-xp"><Sparkles size={15}/> Practice · no XP, just understanding</span>
    </div>
    <div className="quiz-card panel">
      <div className="quiz-kicker"><span>{course.title.toUpperCase()}</span><span>REVIEW {index + 1} OF {missed.length}</span></div>
      <Progress value={((index + (feedback ? 1 : 0)) / missed.length) * 100}/>
      <h1>{current.question}</h1>
      <p className="quiz-description">Choose the best answer. You can take as long as you like here.</p>
      <div className="quiz-options" role="radiogroup" aria-label="Answer options">
        {current.options.map((option, i) => {
          const isKey = Boolean(feedback) && feedback.correctIndex === i;
          const isWrongPick = Boolean(feedback) && feedback.correctIndex !== null && selected === i && i !== feedback.correctIndex;
          return <button key={i} type="button" role="radio" aria-checked={selected === i} onClick={() => !feedback && setSelected(i)} className={`quiz-option ${selected === i ? 'option-selected' : ''} ${isKey ? 'option-correct' : ''} ${isWrongPick ? 'option-wrong' : ''}`}>
            <span className="option-letter">{String.fromCharCode(65 + i)}</span>
            <span>{option}</span>
            {isKey ? <Check size={17}/> : isWrongPick ? <X size={17}/> : null}
          </button>;
        })}
      </div>
      {feedback && <div role="status" className={`answer-feedback ${feedback.correct ? 'feedback-good' : 'feedback-bad'}`}>
        {feedback.correct ? 'Correct! ' : 'Not quite. '}{feedback.explanation}
      </div>}
      {error && <div role="alert" className="answer-feedback feedback-bad">{error}</div>}
      <div className="quiz-footer">
        <span className="quiz-hint"><Zap size={15}/> {rightFirstTime} right so far</span>
        <button className="button button-primary" disabled={(!feedback && selected < 0) || busy} onClick={feedback ? next : check}>
          {busy ? 'Checking…' : feedback ? (index < missed.length - 1 ? 'Next question' : 'See summary') : 'Check answer'} <ArrowRight size={16}/>
        </button>
      </div>
    </div>
    <div className="quiz-bottom-note">Practice never changes your score or XP · Question {index + 1} of {missed.length}</div>
  </div>;
}
