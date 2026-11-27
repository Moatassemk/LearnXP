import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CircleHelp, X, Zap } from 'lucide-react';
import { Progress } from '../components/Common.jsx';
import { FINAL_QUIZ, getContent } from '../data/courseContent.js';
import { QUIZ_SECONDS, XP_PER_QUIZ_ANSWER, getPassScore, passPercentFor } from '../utils/progress.js';
import { readSession, writeSession, removeSession } from '../services/storage.js';
import { checkQuizAnswer, gradeQuizAttempt } from '../services/coursesApi.js';

// A saved question order is only reused when it is still a permutation of the questions we have now.
const isOrder = (order, count) => Array.isArray(order) && order.length === count
  && order.every(value => Number.isInteger(value) && value >= 0 && value < count) && new Set(order).size === count;

function shuffleOrder(count) {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// Grades already returned by the API, kept so a refresh does not lose the feedback for earlier answers.
function savedChecks(value, count) {
  const checks = {};
  if (!value || typeof value !== 'object') return checks;
  Object.entries(value).forEach(([key, check]) => {
    const i = Number(key);
    if (!Number.isInteger(i) || i < 0 || i >= count || !check || !Number.isInteger(check.correctIndex)) return;
    checks[i] = { correct: Boolean(check.correct), correctIndex: check.correctIndex, explanation: String(check.explanation || '') };
  });
  return checks;
}

// Restores a quiz that was in progress (refresh, accidental Back) – only if it still fits the current questions.
function restore(storageKey, count) {
  const saved = readSession(storageKey);
  const blank = { index: 0, answers: [], submitted: false, startedAt: Date.now(), order: null, checks: {} };
  if (!saved || !Number.isInteger(saved.index) || saved.index < 0 || saved.index >= count || !Array.isArray(saved.answers)) return blank;
  const answers = saved.answers.slice(0, count).map(a => (Number.isInteger(a) ? a : undefined));
  const startedAt = Number.isFinite(saved.startedAt) && saved.startedAt <= Date.now() ? saved.startedAt : Date.now();
  return {
    index: saved.index,
    answers,
    submitted: Boolean(saved.submitted) && answers[saved.index] !== undefined,
    startedAt,
    order: isOrder(saved.order, count) ? saved.order : null,
    checks: savedChecks(saved.checks, count),
  };
}

export function Quiz({ course, go, finishQuiz, timerEnabled = false, storageKey }) {
  // The API knows a bundled course's questions by position ("react-q1"), and instructor courses arrive with their
  // own ids; either way every question has a stable id to be graded by.
  const questions = getContent(course).quiz.map((question, index) => ({ ...question, id: question.id || `${course.id}-q${index + 1}` }));
  // Every quiz is graded by the API; this browser never receives an answer key.
  const passPercent = passPercentFor(course);
  const passScore = getPassScore(questions.length, passPercent);
  const [initial] = useState(() => restore(storageKey, questions.length));
  // Instructors can shuffle the order; the chosen order is kept for the whole attempt, including a refresh.
  const [order] = useState(() => (course.settings?.shuffleQuiz ? (initial.order || shuffleOrder(questions.length)) : questions.map((_, i) => i)));
  const ordered = order.map(position => questions[position]);
  const [index, setIndex] = useState(initial.index);
  const [answers, setAnswers] = useState(initial.answers);
  const [submitted, setSubmitted] = useState(initial.submitted);
  const [checks, setChecks] = useState(initial.checks);
  // The timer reads the clock: refreshing the page or switching tabs cannot give extra time, and background throttling cannot lose time.
  const [startedAt, setStartedAt] = useState(initial.startedAt);
  const [now, setNow] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const finishing = useRef(false);

  const timeLeft = Math.max(0, QUIZ_SECONDS - Math.floor(Math.max(0, now - startedAt) / 1000));
  const expired = timerEnabled && !submitted && timeLeft <= 0;
  const locked = submitted || expired;
  useEffect(() => {
    if (!timerEnabled || locked) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [timerEnabled, locked, index]);

  useEffect(() => {
    if (!storageKey) return;
    writeSession(storageKey, { index, answers: Array.from(answers, a => (a === undefined ? null : a)), submitted: locked, startedAt, order, checks });
  }, [storageKey, index, answers, locked, startedAt, order, checks]);

  // Every new question gets a fresh clock (the first render keeps the one restored from storage).
  const settled = useRef(false);
  useEffect(() => {
    if (!settled.current) { settled.current = true; return; }
    setStartedAt(Date.now());
    setError('');
  }, [index]);

  const current = ordered[index];
  const selected = answers[index] ?? -1;
  const pick = (i) => { if (!locked && !checking) setAnswers(prev => { const next = [...prev]; next[index] = i; return next; }); };
  const correctSoFar = Object.values(checks).filter(check => check.correct).length;
  const toServerIndex = (question, choice) => (Number.isInteger(choice) && choice >= 0 ? (question.optionIndexes?.[choice] ?? choice) : null);
  const toDisplayIndex = (question, serverIndex) => (question.optionIndexes ? question.optionIndexes.indexOf(serverIndex) : serverIndex);

  // Ask the API about one answer. It returns the verdict, the right option and the explanation – never the whole key.
  const checkAnswer = async (questionIndex, choice) => {
    const question = ordered[questionIndex];
    if (!question?.id) { setError('This question cannot be checked right now. Please reload the page.'); return; }
    setChecking(true);
    setError('');
    try {
      const result = await checkQuizAnswer(course.id, question.id, toServerIndex(question, choice));
      setChecks(previous => ({ ...previous, [questionIndex]: { correct: Boolean(result.correct), correctIndex: toDisplayIndex(question, result.correctIndex), explanation: result.explanation || '' } }));
      setSubmitted(true);
    } catch (failure) {
      setError(failure?.message || 'Could not check that answer. Check your connection and try again.');
    } finally {
      setChecking(false);
    }
  };

  // Time ran out after an answer was chosen but before it was submitted: the choice still counts, so ask the API to
  // grade it once instead of silently dropping it.
  const expiryChecked = useRef(new Set());
  useEffect(() => {
    if (!expired || submitted || checking || selected < 0 || checks[index] || expiryChecked.current.has(index)) return;
    expiryChecked.current.add(index);
    checkAnswer(index, selected);
  });

  // The attempt is graded again as a whole, and the API returns the progress it recorded for it.
  const finishAttempt = async () => {
    finishing.current = true;
    setChecking(true);
    setError('');
    try {
      const result = await gradeQuizAttempt(course.id, ordered.map((question, i) => ({ id: question.id, selected: toServerIndex(question, answers[i]) })));
      removeSession(storageKey);
      finishQuiz(result);
    } catch (failure) {
      finishing.current = false;
      setError(failure?.message || 'Could not check your answers. Check your connection and try again.');
    } finally {
      setChecking(false);
    }
  };

  const submitOrContinue = () => {
    if (!locked) {
      if (selected < 0 || checking) return;
      checkAnswer(index, selected);
      return;
    }
    if (index < ordered.length - 1) { setIndex(index + 1); setSubmitted(false); return; }
    if (finishing.current || checking) return;                       // ignore double clicks on "See results"
    finishAttempt();
  };

  // Keyboard: 1–4 or A–D choose an answer, Enter submits / continues.
  const latest = useRef(null);
  useEffect(() => { latest.current = { pick, submitOrContinue }; });
  useEffect(() => {
    const onKey = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = event.key.toLowerCase();
      const choice = '1234'.includes(k) && k ? Number(k) - 1 : ['a', 'b', 'c', 'd'].indexOf(k);
      if (choice >= 0 && choice < 4) latest.current?.pick(choice);
      else if (event.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') latest.current?.submitOrContinue();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!current) return <div className="quiz-wrap"><div className="quiz-card panel"><h1>This quiz has no questions yet</h1><p className="quiz-description">Add questions to the course to enable the final quiz.</p><button className="button button-secondary" onClick={() => go('Course Details')}>Back to course</button></div></div>;

  const feedback = checks[index];
  const answerKey = feedback ? feedback.correctIndex : null;
  const isRight = Boolean(feedback?.correct);
  const timeUp = expired && selected < 0;
  const showFeedback = locked && (timeUp || Boolean(feedback));

  return <div className="quiz-wrap">
    <div className="quiz-header">
      <button className="back-link" onClick={() => go('Lesson', { lesson: FINAL_QUIZ })}>← Back to lesson</button>
      <span className="quiz-xp"><Zap size={15} fill="currentColor"/> {XP_PER_QUIZ_ANSWER} XP per correct answer</span>
    </div>
    <div className="quiz-card panel">
      <div className="quiz-kicker"><span>{course.title.toUpperCase()}</span><span>QUESTION {index + 1} OF {ordered.length}</span></div>
      <Progress value={((index + (locked ? 1 : 0)) / ordered.length) * 100}/>
      <h1>{current.question}</h1>
      <p className="quiz-description">Choose the best answer to test your understanding.</p>
      <div className="quiz-options" role="radiogroup" aria-label="Answer options">
        {current.options.map((option, i) => {
          const isKey = locked && answerKey === i;
          const isWrongPick = locked && answerKey !== null && selected === i && i !== answerKey;
          return <button key={i} type="button" role="radio" aria-checked={selected === i} onClick={() => pick(i)} className={`quiz-option ${selected === i ? 'option-selected' : ''} ${isKey ? 'option-correct' : ''} ${isWrongPick ? 'option-wrong' : ''}`}>
            <span className="option-letter">{String.fromCharCode(65 + i)}</span>
            <span>{option}</span>
            {isKey ? <Check size={17}/> : isWrongPick ? <X size={17}/> : null}
          </button>;
        })}
      </div>
      {showFeedback && <div role="status" className={`answer-feedback ${isRight ? 'feedback-good' : 'feedback-bad'}`}>
        {isRight ? 'Correct! ' : timeUp ? 'Time’s up! ' : 'Not quite. '}{feedback?.explanation || ''}
      </div>}
      {error && <div role="alert" className="answer-feedback feedback-bad">{error}</div>}
      <div className="quiz-footer">
        <span className="quiz-hint"><CircleHelp size={15}/> {locked ? `${correctSoFar} correct so far` : timerEnabled ? `⏱ ${timeLeft}s left` : 'Take your time — you’ve got this.'}</span>
        <button className="button button-primary" disabled={(!locked && selected < 0) || checking} onClick={submitOrContinue}>
          {checking ? 'Checking…' : !locked ? 'Submit answer' : index < ordered.length - 1 ? 'Next question' : 'See results'} <ArrowRight size={16}/>
        </button>
      </div>
    </div>
    <div className="quiz-bottom-note">Your progress is saved automatically · Question {index + 1} of {ordered.length} · {passScore} of {ordered.length} correct to pass ({passPercent}%)</div>
  </div>;
}
