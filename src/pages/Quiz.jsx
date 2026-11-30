import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CircleHelp, X, Zap } from 'lucide-react';
import { Progress } from '../components/Common.jsx';
import { FINAL_QUIZ, getContent } from '../data/courseContent.js';
import { QUIZ_SECONDS, XP_PER_QUIZ_ANSWER, getPassScore, passPercentFor } from '../utils/progress.js';
import { readSession, writeSession, removeSession } from '../services/storage.js';
import { checkQuizAnswer, expireQuizAttempt, gradeQuizAttempt, saveQuizAnswers, startQuizAttempt } from '../services/coursesApi.js';

// A saved question order is only reused when it is still a permutation of the questions we have now.
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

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
  const blank = { index: 0, answers: [], submitted: false, startedAt: Date.now(), order: null, checks: {}, attemptId: '', deadline: 0 };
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
    attemptId: typeof saved.attemptId === 'string' && saved.attemptId ? saved.attemptId : '',
    deadline: Number.isFinite(saved.deadline) && saved.deadline > 0 ? saved.deadline : 0,
  };
}

export function Quiz({ course, go, finishQuiz, storageKey, extraTimePercent = 0 }) {
  // The API knows a bundled course's questions by position ("react-q1"), and instructor courses arrive with their
  // own ids; either way every question has a stable id to be graded by.
  const questions = getContent(course).quiz.map((question, index) => ({ ...question, id: question.id || `${course.id}-q${index + 1}` }));
  // Every quiz is graded by the API; this browser never receives an answer key.
  const passPercent = passPercentFor(course);
  const passScore = getPassScore(questions.length, passPercent);
  const timerEnabled = Boolean(course.settings?.quizTimer);
  const [initial] = useState(() => restore(storageKey, questions.length));
  // Instructors can shuffle the order; the chosen order is kept for the whole attempt, including a refresh.
  const [order] = useState(() => (course.settings?.shuffleQuiz ? (initial.order || shuffleOrder(questions.length)) : questions.map((_, i) => i)));
  const ordered = order.map(position => questions[position]);
  const [index, setIndex] = useState(initial.index);
  const [answers, setAnswers] = useState(initial.answers);
  const [submitted, setSubmitted] = useState(initial.submitted);
  const [checks, setChecks] = useState(initial.checks);
  // The server opens one attempt (and, when the timer is on, one deadline); a refresh reuses it instead of resetting it.
  const [attemptId, setAttemptId] = useState(initial.attemptId);
  const [deadline, setDeadline] = useState(initial.deadline);
  const startedAttempt = useRef(false);
  const attemptRequest = useRef(null);
  // Optional self-rating per question; the server records it with the attempt and shows calibration later.
  const [confidence, setConfidence] = useState([]);
  // The timer reads the clock: refreshing the page or switching tabs cannot give extra time, and background throttling cannot lose time.
  const [startedAt, setStartedAt] = useState(initial.startedAt);
  const [now, setNow] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const finishing = useRef(false);
  const latestAnswers = useRef(initial.answers);
  const latestConfidence = useRef([]);
  const saveVersion = useRef(0);
  const savedVersion = useRef(0);
  const saveQueue = useRef(Promise.resolve());

  // The same accommodation the server applies to the attempt deadline: every question gets proportionally longer.
  const questionSeconds = QUIZ_SECONDS * (1 + (Number(extraTimePercent) || 0) / 100);
  const timeLeft = Math.max(0, questionSeconds - Math.floor(Math.max(0, now - startedAt) / 1000));
  const expired = timerEnabled && !submitted && timeLeft <= 0;
  // The server deadline is the attempt's real limit; the browser keeps ticking while feedback is open so it cannot
  // quietly pass while the question still looks answerable.
  const attemptLeft = deadline ? Math.max(0, deadline - now) : null;
  const attemptExpired = attemptLeft !== null && attemptLeft <= 0;
  const locked = submitted || expired || attemptExpired;
  useEffect(() => {
    if (!deadline && (!timerEnabled || locked)) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [timerEnabled, locked, index, deadline]);

  useEffect(() => {
    if (!storageKey) return;
    writeSession(storageKey, { index, answers: Array.from(answers, a => (a === undefined ? null : a)), submitted: locked, startedAt, order, checks, attemptId, deadline });
  }, [storageKey, index, answers, locked, startedAt, order, checks, attemptId, deadline]);

  // One server attempt per quiz. The promise is kept so the first answer check can wait for it instead of racing it.
  const requestAttempt = useCallback(() => {
    if (!attemptRequest.current) {
      attemptRequest.current = startQuizAttempt(course.id)
        .then(started => {
          setAttemptId(started.attemptId);
          setDeadline(Number.isFinite(started.remainingMs) ? Date.now() + started.remainingMs : 0);
          return started.attemptId;
        })
        .catch(failure => {
          attemptRequest.current = null;
          throw failure;
        });
    }
    return attemptRequest.current;
  }, [course.id]);

  useEffect(() => {
    if (!questions.length || attemptId || startedAttempt.current) return undefined;
    startedAttempt.current = true;
    let active = true;
    requestAttempt().catch(() => { if (active) setError('This quiz could not be started. Reload the page and try again.'); });
    return () => { active = false; };
  }, [attemptId, course.id, timerEnabled, questions.length, requestAttempt]);

  // Every new question gets a fresh clock (the first render keeps the one restored from storage).
  const settled = useRef(false);
  useEffect(() => {
    if (!settled.current) { settled.current = true; return; }
    setStartedAt(Date.now());
    setError('');
  }, [index]);

  const current = ordered[index];
  const selected = answers[index] ?? -1;
  const toServerIndex = (question, choice) => (Number.isInteger(choice) && choice >= 0 ? (question.optionIndexes?.[choice] ?? choice) : null);
  const toDisplayIndex = (question, serverIndex) => (question.optionIndexes ? question.optionIndexes.indexOf(serverIndex) : serverIndex);
  const attemptPayload = (nextAnswers = latestAnswers.current, nextConfidence = latestConfidence.current) => ordered.map((question, i) => ({
    id: question.id,
    selected: toServerIndex(question, nextAnswers[i]),
    ...(nextConfidence[i] ? { confidence: nextConfidence[i] } : {}),
  }));
  // Saves are serialized so a slow request can never overwrite a newer choice. The latest failure is surfaced and
  // kept pending for the deadline flush to retry.
  const persistAnswers = (nextAnswers = latestAnswers.current, nextConfidence = latestConfidence.current) => {
    // Count the edit even before the attempt id arrives, so the deadline flush cannot mistake it for saved work.
    const version = ++saveVersion.current;
    if (!attemptId) return Promise.resolve();
    const payload = attemptPayload(nextAnswers, nextConfidence);
    const job = saveQueue.current.then(async () => {
      try {
        await saveQuizAnswers(course.id, attemptId, payload);
        savedVersion.current = Math.max(savedVersion.current, version);
        if (version === saveVersion.current) setSaveError('');
        return true;
      } catch (failure) {
        setSaveError(failure?.message || 'Your answer could not be saved. Check your connection and try again.');
        throw failure;
      }
    });
    saveQueue.current = job.catch(() => {});
    return job;
  };
  const flushAnswers = async () => {
    await saveQueue.current;
    if (savedVersion.current >= saveVersion.current) return;
    await persistAnswers();
  };
  const pick = (i) => {
    if (locked || checking) return;
    const next = [...answers]; next[index] = i;
    latestAnswers.current = next;
    setAnswers(next);
    persistAnswers(next, latestConfidence.current).catch(() => {});
  };
  const pickConfidence = (value) => {
    const next = [...confidence]; next[index] = value;
    latestConfidence.current = next;
    setConfidence(next);
    persistAnswers(latestAnswers.current, next).catch(() => {});
  };
  const correctSoFar = Object.values(checks).filter(check => check.correct).length;

  // Ask the API about one answer. It returns the verdict, the right option and the explanation – never the whole key.
  const checkAnswer = async (questionIndex, choice) => {
    const question = ordered[questionIndex];
    if (!question?.id) { setError('This question cannot be checked right now. Please reload the page.'); return; }
    setChecking(true);
    setError('');
    try {
      // The API grades answers only inside the attempt it issued; wait for it if the learner was faster than the start.
      const id = attemptId || await requestAttempt();
      const result = await checkQuizAnswer(course.id, id, question.id, toServerIndex(question, choice));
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
    if (!expired || attemptExpired || submitted || checking || selected < 0 || checks[index] || expiryChecked.current.has(index)) return;
    expiryChecked.current.add(index);
    checkAnswer(index, selected);
  });

  // The attempt is graded again as a whole, and the API returns the progress it recorded for it. At the deadline
  // the same answers go to the expiry route, which grades them server-side instead of leaving the attempt open.
  const finishAttempt = async ({ expired = false } = {}) => {
    if (!expired && attemptExpired) { setError('The attempt time ran out. Go back to the lesson to start a new attempt.'); return; }
    if (!attemptId) { setError('This quiz has not started yet. Reload the page and try again.'); return; }
    finishing.current = true;
    setChecking(true);
    setError('');
    try {
      // A stale final answer would be worse than a late one: make sure the server has the latest selection before
      // expiry is allowed to grade it.
      if (expired) await flushAnswers();
      const payload = attemptPayload();
      const result = await (expired
        ? expireQuizAttempt(course.id, attemptId)
        : gradeQuizAttempt(course.id, attemptId, payload));
      removeSession(storageKey);
      finishQuiz(result);
    } catch (failure) {
      finishing.current = false;
      // A normal submission can lose the race with the server deadline. Fall back to the expiry route instead of
      // showing a lockout error after the attempt clock has already reached zero.
      if (!expired && attemptExpired) return finishAttempt({ expired: true });
      setError(failure?.message || 'Could not check your answers. Check your connection and try again.');
    } finally {
      setChecking(false);
    }
  };

  // Give the learner a result at the deadline rather than a locked quiz: send the answers selected so far once.
  const finishAttemptRef = useRef(null);
  useEffect(() => { finishAttemptRef.current = finishAttempt; });
  const expirySubmitted = useRef(false);
  useEffect(() => {
    // Don't race a normal submission that is already in flight; its catch path falls back to expiry if needed.
    if (!attemptExpired || !attemptId || expirySubmitted.current || finishing.current) return;
    expirySubmitted.current = true;
    finishAttemptRef.current({ expired: true });
  }, [attemptExpired, attemptId]);

  const submitOrContinue = () => {
    if (attemptExpired) {
      if (!finishing.current && !checking) finishAttempt({ expired: true });
      return;
    }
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
      <div className="confidence-picker" role="group" aria-label="How sure are you?">
        <span>How sure are you?</span>
        {[['low', 'Guessing'], ['medium', 'Fairly sure'], ['high', 'Certain']].map(([value, label]) => <button type="button" key={value} disabled={locked} aria-pressed={(confidence[index] || '') === value} className={`confidence-option ${(confidence[index] || '') === value ? 'confidence-picked' : ''}`} onClick={() => pickConfidence(value)}>{label}</button>)}
      </div>
      {showFeedback && <div role="status" className={`answer-feedback ${isRight ? 'feedback-good' : 'feedback-bad'}`}>
        {isRight ? 'Correct! ' : timeUp ? 'Time’s up! ' : 'Not quite. '}{feedback?.explanation || ''}
      </div>}
      {attemptExpired && <div role="alert" className="answer-feedback feedback-bad">{checking ? 'The attempt time ran out. Submitting the answers you selected…' : 'The attempt time ran out. Your selected answers can be submitted for grading.'}</div>}
      {saveError && <div role="alert" className="answer-feedback feedback-bad">{saveError}</div>}
      {error && <div role="alert" className="answer-feedback feedback-bad">{error}</div>}
      <div className="quiz-footer">
        <span className="quiz-hint"><CircleHelp size={15}/> {locked ? `${correctSoFar} correct so far` : timerEnabled ? `⏱ ${timeLeft}s left` : 'Take your time — you’ve got this.'}</span>
        <button className="button button-primary" disabled={(!locked && selected < 0) || checking || (attemptExpired && !attemptId)} onClick={submitOrContinue}>
          {checking ? 'Checking…' : attemptExpired ? 'Submit answers' : !locked ? 'Submit answer' : index < ordered.length - 1 ? 'Next question' : 'See results'} <ArrowRight size={16}/>
        </button>
      </div>
    </div>
    <div className="quiz-bottom-note">
      Your progress is saved automatically · Question {index + 1} of {ordered.length} · {passScore} of {ordered.length} correct to pass ({passPercent}%)
      {attemptLeft !== null && <> · {attemptExpired ? 'Attempt time is up' : `Attempt time left ${clock(attemptLeft)}`}</>}
    </div>
  </div>;
}
