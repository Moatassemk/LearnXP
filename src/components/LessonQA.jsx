import React, { useEffect, useState } from 'react';
import { MessageSquare, ThumbsUp } from 'lucide-react';
import { acceptAnswer, askQuestion, fetchQuestions, postAnswer, toggleAnswerVote } from '../services/qa.js';

const when = (iso) => new Date(iso).toLocaleDateString();

const Author = ({ author, instructor }) => <span className="qa-author">
  <strong>{author.name}</strong>
  {instructor && <span className="qa-badge">Instructor</span>}
</span>;

const sortAnswers = (answers) => [...answers].sort((a, b) => Number(b.accepted) - Number(a.accepted)
  || b.upvotes - a.upvotes
  || new Date(a.createdAt) - new Date(b.createdAt)
  || a.id.localeCompare(b.id));

export function LessonQA({ courseId, lessonTitle }) {
  const [questions, setQuestions] = useState([]);
  const [canPost, setCanPost] = useState(true);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [answerFor, setAnswerFor] = useState(null);
  const [answerDraft, setAnswerDraft] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchQuestions(courseId, lessonTitle)
      .then(data => {
        if (!active) return;
        setQuestions(data.questions);
        setCanPost(data.canPost);
        setReason(data.reason || '');
      })
      .catch(() => { if (active) setError('Questions could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId, lessonTitle]);

  const replaceAnswer = (questionId, answer) => setQuestions(previous => previous.map(question => (question.id === questionId
    ? { ...question, answers: sortAnswers([...question.answers.filter(item => item.id !== answer.id), answer]) }
    : question)));

  const replaceQuestion = (question) => setQuestions(previous => previous.map(item => (item.id === question.id ? question : item)));

  const submitQuestion = async (event) => {
    event.preventDefault();
    if (draft.trim().length < 5) { setError('Write a question of at least 5 characters.'); return; }
    setBusy(true); setError('');
    try {
      const { question } = await askQuestion(courseId, lessonTitle, draft.trim());
      setQuestions(previous => [question, ...previous]);
      setDraft('');
    } catch (failure) {
      setError(failure?.message || 'Could not post your question.');
    } finally { setBusy(false); }
  };

  const submitAnswer = async (event, questionId) => {
    event.preventDefault();
    if (answerDraft.trim().length < 5) { setError('Write an answer of at least 5 characters.'); return; }
    setBusy(true); setError('');
    try {
      const { answer } = await postAnswer(questionId, answerDraft.trim());
      replaceAnswer(questionId, answer);
      setAnswerFor(null);
      setAnswerDraft('');
    } catch (failure) {
      setError(failure?.message || 'Could not post your answer.');
    } finally { setBusy(false); }
  };

  const accept = async (answerId) => {
    setBusy(true); setError('');
    try {
      const { question } = await acceptAnswer(answerId);
      replaceQuestion(question);
    } catch (failure) {
      setError(failure?.message || 'Could not update the accepted answer.');
    } finally { setBusy(false); }
  };

  const vote = async (questionId, answerId) => {
    setBusy(true); setError('');
    try {
      const { answer } = await toggleAnswerVote(answerId);
      replaceAnswer(questionId, answer);
    } catch (failure) {
      setError(failure?.message || 'Could not save your vote.');
    } finally { setBusy(false); }
  };

  return <section className="panel qa-panel" aria-labelledby={`qa-heading-${courseId}`}>
    <div className="section-header">
      <div>
        <h2 id={`qa-heading-${courseId}`}>Questions &amp; answers</h2>
        <p>{questions.length ? `${questions.length} question${questions.length === 1 ? '' : 's'} on this lesson` : 'Ask when something is unclear — another learner or the instructor will answer.'}</p>
      </div>
    </div>

    {error && <p className="review-note review-note-error" role="alert">{error}</p>}
    {loading && <p className="review-empty">Loading questions…</p>}

    {canPost
      ? <form className="qa-form" onSubmit={submitQuestion}>
        <label className="review-label" htmlFor={`qa-question-${courseId}`}>Your question
          <textarea id={`qa-question-${courseId}`} rows={2} maxLength={800} value={draft} onChange={event => setDraft(event.target.value)} placeholder="What are you stuck on?"/>
        </label>
        <div className="qa-form-actions">
          <button className="button button-primary" type="submit" disabled={busy || draft.trim().length < 5}>{busy ? 'Posting…' : 'Post question'}</button>
          <small>{800 - draft.length} characters left</small>
        </div>
      </form>
      : <p className="review-empty">{reason || 'Start this course to join the discussion.'}</p>}

    {!loading && !questions.length && <p className="review-empty">No questions on this lesson yet. Ask the first one.</p>}

    <ul className="qa-list">
      {questions.map(question => <li className="qa-question" key={question.id}>
        <div className="qa-question-head">
          <Author author={question.author} instructor={question.instructor}/>
          <span>{when(question.createdAt)}</span>
        </div>
        <p>{question.body}</p>

        {question.answers.length > 0 && <ul className="qa-answers">
          {question.answers.map(answer => <li className="qa-answer" key={answer.id}>
            <div className="qa-answer-head">
              {answer.accepted && <span className="qa-badge qa-accepted">Accepted</span>}
              <Author author={answer.author} instructor={answer.instructor}/>
              {question.canAccept && <button type="button" className="text-button qa-accept" onClick={() => accept(answer.id)} disabled={busy}>{answer.accepted ? 'Unaccept' : 'Accept'}</button>}
              <button type="button" className={`qa-vote ${answer.voted ? 'qa-voted' : ''}`} aria-pressed={answer.voted} aria-label={`Upvote answer by ${answer.author.name}`} onClick={() => vote(question.id, answer.id)} disabled={busy}>
                <ThumbsUp size={13}/> {answer.upvotes}
              </button>
            </div>
            <p>{answer.body}</p>
          </li>)}
        </ul>}

        {canPost && (answerFor === question.id
          ? <form className="qa-form qa-answer-form" onSubmit={event => submitAnswer(event, question.id)}>
            <label className="review-label" htmlFor={`qa-answer-${question.id}`}>Your answer
              <textarea id={`qa-answer-${question.id}`} rows={2} maxLength={800} value={answerDraft} onChange={event => setAnswerDraft(event.target.value)} placeholder="Explain it in your own words."/>
            </label>
            <div className="qa-form-actions">
              <button className="button button-primary" type="submit" disabled={busy || answerDraft.trim().length < 5}>{busy ? 'Posting…' : 'Post answer'}</button>
              <button className="text-button" type="button" onClick={() => { setAnswerFor(null); setAnswerDraft(''); }}>Cancel</button>
            </div>
          </form>
          : <button type="button" className="text-button qa-answer-open" onClick={() => { setAnswerFor(question.id); setAnswerDraft(''); }}>
            <MessageSquare size={14}/> Answer
          </button>)}
      </li>)}
    </ul>
  </section>;
}
