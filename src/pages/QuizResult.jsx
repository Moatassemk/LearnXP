import React from 'react';
import { getPassScore, passPercentFor } from '../utils/progress.js';
import { ArrowRight, Award, Check, Clock3, RotateCcw, Sparkles, Target, X, Zap } from 'lucide-react';

export function QuizResult({ go, course, bestScore, xpEarned = 0, score = 0, total = 5, passed = false, courseCompleted = false, topicBreakdown = [], answerReview = [] }) {
  const lessonCount = course?.lessonTitles?.length ?? 7;
  const passPercent = passPercentFor(course);
  const percentage = total ? Math.round((score / total) * 100) : 0;
  const strongTopics = topicBreakdown.filter(item => item.percentage >= 70).map(item => item.topic);
  const reviewTopics = topicBreakdown.filter(item => item.percentage < 70).map(item => item.topic);

  return <div className="result-wrap">
    <div className="result-confetti">{courseCompleted ? '🏆' : passed ? '✦' : '💡'}</div>
    <div className="eyebrow">{(course?.title || 'COURSE').toUpperCase()}</div>
    <h1>{courseCompleted ? 'Course completed! 🎉' : passed ? 'Quiz passed! 🎉' : 'Keep practicing 💪'}</h1>
    <p className="result-subtitle">{courseCompleted ? 'Amazing work! You completed all lessons and passed the final quiz.' : passed ? `Great job! Your quiz result is saved. Finish all ${lessonCount} lessons to complete the course.` : `You need at least ${getPassScore(total, passPercent)} correct answers to pass. Review the topics below and try again.`}</p>
    <div className="panel result-card">
      <div className="score-ring" style={{ background: `conic-gradient(var(--primary) 0 ${percentage}%, #ecebff ${percentage}% 100%)` }}><div><strong>{percentage}<span>%</span></strong><small>{percentage >= 80 ? 'Excellent!' : percentage >= 60 ? 'Good effort!' : 'Keep going!'}</small></div></div>
      <h2>{score} of {total} correct</h2>
      <p>{percentage >= 80 ? `You have a solid understanding of ${course?.title || 'this course'}.` : 'Use the topic breakdown to decide what to review next.'}</p>
      <div className="result-metrics">
        <div><span>XP earned</span><strong className="metric-xp"><Zap size={16} fill="currentColor"/> +{xpEarned} XP</strong></div>
        <div><span>Passing score</span><strong><Target size={15}/> {passPercent}%</strong></div>
        <div><span>Accuracy</span><strong className="metric-green">{percentage}%</strong></div>
      </div>
      <section className="result-topic-section">
        <h3>Topic breakdown</h3>
        {topicBreakdown.map(item => <div className="topic-result" key={item.topic}><div className="topic-result-top"><span>{item.topic}</span><strong>{item.correct}/{item.total}</strong></div><div className="topic-track"><span style={{ width: `${item.percentage}%` }}/></div><small>{item.percentage >= 70 ? 'Looking good' : 'Worth reviewing'}</small></div>)}
        {strongTopics.length > 0 && <p className="topic-summary"><Check size={14}/> Strengths: {strongTopics.join(', ')}</p>}
        {reviewTopics.length > 0 && <p className="topic-summary topic-summary-warn"><Target size={14}/> Review next: {reviewTopics.join(', ')}</p>}
      </section>
      {answerReview.length > 0 && <section className="result-answer-review"><h3>Answer review</h3>{answerReview.map((item, index) => <div className="answer-review-item" key={`${item.topic}-${index}`}><div className="answer-review-title"><span className={item.isCorrect ? 'answer-review-icon good' : 'answer-review-icon bad'}>{item.isCorrect ? <Check size={13}/> : <X size={13}/>}</span><div><small>{item.topic}</small><strong>{index + 1}. {item.question}</strong></div></div><p>{item.explanation}</p>{!item.isCorrect && <small className="correct-answer">Correct answer: {item.options[item.correct]}</small>}</div>)}</section>}
      <div className="result-actions">{answerReview.some(item => !item.isCorrect) && <button className="button button-secondary" onClick={() => go('Practice', { courseId: course?.id })}><Sparkles size={15}/> Practice missed questions</button>}<button className="button button-secondary" onClick={() => go('Quiz')}><RotateCcw size={15}/> Try again</button>{courseCompleted && <button className="button button-secondary" onClick={() => go('Certificate')}><Award size={15}/> Certificate</button>}<button className="button button-primary" onClick={() => go(course?.id === 'react' ? 'Learning Path' : 'Course Details')}>Continue learning <ArrowRight size={16}/></button></div>
      <div className="result-time-note"><Clock3 size={13}/> {bestScore != null ? `Best score: ${bestScore} / ${total} · ` : ''}Results are saved to your LearnXP account.</div>
    </div>
  </div>;
}
