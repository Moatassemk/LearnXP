import React, { useState } from 'react';
import { Bot, ChevronDown, ChevronUp, Send, Sparkles } from 'lucide-react';
import { askTutor } from '../services/ai.js';

export function AiTutor({ courseId, lessonTitle }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (question.trim().length < 3) return;
    setBusy(true); setError(''); setAnswer('');
    try {
      const result = await askTutor(courseId, lessonTitle, question.trim());
      setAnswer(result.answer);
    } catch (failure) {
      setError(failure?.code === 'AI_SETUP' ? 'The AI tutor is not configured by the site owner yet.' : failure?.message || 'The tutor could not answer right now.');
    } finally { setBusy(false); }
  };

  return <section className={`panel ai-tutor ${open ? 'ai-tutor-open' : ''}`}>
    <button type="button" className="ai-tutor-toggle" onClick={() => setOpen(value => !value)} aria-expanded={open}>
      <span className="ai-tutor-mark"><Sparkles size={17}/></span>
      <span><strong>Ask the AI tutor</strong><small>Get a hint for this lesson, not just the answer.</small></span>
      {open ? <ChevronUp size={17}/> : <ChevronDown size={17}/>}
    </button>
    {open && <div className="ai-tutor-body">
      {!answer && !error && <p className="ai-tutor-intro"><Bot size={15}/> The tutor uses this course and lesson as context. Ask about the concept you are stuck on.</p>}
      {answer && <div className="ai-tutor-answer" role="status"><Bot size={16}/><p>{answer}</p></div>}
      {error && <div className="auth-error" role="alert">{error}</div>}
      <form className="ai-tutor-form" onSubmit={submit}>
        <input aria-label="Question for the AI tutor" maxLength={1500} value={question} onChange={event => setQuestion(event.target.value)} placeholder="Why does this loop stop there?"/>
        <button type="submit" className="button button-primary" disabled={busy || question.trim().length < 3}>{busy ? 'Thinking…' : <><Send size={14}/> Ask</>}</button>
      </form>
      <small className="ai-tutor-footnote">AI can make mistakes. Check the lesson and your code.</small>
    </div>}
  </section>;
}
