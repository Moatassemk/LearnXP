import React, { useEffect, useState } from 'react';
import { BookOpen, Zap, Clock3, Check, ArrowRight, Play, Award, Star, Trash2, Bookmark, BookmarkCheck, Timer, CalendarClock } from 'lucide-react';
import { Progress } from '../components/Common.jsx';
import { FINAL_QUIZ, getSyllabus, getCourseMinutes, getContent } from '../data/courseContent.js';
import { getCourseProgress, quizPassed, lessonKey, isEnrolled, getPassScore, passPercentFor, QUIZ_SECONDS, localDateKey, planPace } from '../utils/progress.js';
import { fetchReviews, saveReview, deleteReview } from '../services/reviews.js';

const formatMinutes = (total) => (total >= 60 ? `${Math.floor(total / 60)}h ${total % 60}m` : `${total}m`);

// Read-only stars; the picker below is the interactive version.
const Stars = ({ value, size = 15 }) => <span className="stars" aria-hidden="true">
  {[1, 2, 3, 4, 5].map(n => <Star key={n} size={size} className={n <= Math.round(value) ? 'star-on' : 'star-off'} fill={n <= Math.round(value) ? 'currentColor' : 'none'}/>)}
</span>;

export function CourseDetails({ course, go, startLearning, progress, onEnroll = () => {}, onToggleSave = () => {}, onSetTarget = () => {} }) {
  const syllabus = getSyllabus(course);
  const isDone = (lesson) => (lesson === FINAL_QUIZ ? quizPassed(course, progress) : progress.completedLessons.includes(lessonKey(course.key, lesson)));
  const completedCount = course.lessonTitles.filter(isDone).length;
  const isCourseCompleted = progress.completedCourses.includes(course.key);
  const percent = getCourseProgress(course, progress);
  const enrolled = isEnrolled(course, progress);
  const passScore = getPassScore(getContent(course).quiz.length, passPercentFor(course));
  const timedQuiz = Boolean(course.settings?.quizTimer);
  const nextLesson = syllabus.find(lesson => !isDone(lesson)) || FINAL_QUIZ;
  const target = progress.targets?.[course.key] || '';
  const pace = planPace(course, progress, target);

  // ---- reviews ----
  const [reviews, setReviews] = useState({ summary: { count: 0, average: null }, reviews: [], mine: null });
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewError, setReviewError] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetchReviews(course.id)
      .then(data => {
        if (!active) return;
        setReviews(data);
        setRating(data.mine?.rating || 0);
        setComment(data.mine?.comment || '');
      })
      .catch(() => { if (active) setReviewError('Reviews could not be loaded.'); })
      .finally(() => { if (active) setReviewsLoading(false); });
    return () => { active = false; };
  }, [course.id]);

  const submitReview = async (event) => {
    event.preventDefault();
    if (!rating) { setReviewError('Choose a star rating first.'); return; }
    setSaving(true); setReviewError(''); setReviewNotice('');
    try {
      const { review, summary } = await saveReview(course.id, { rating, comment });
      setReviews(previous => ({ summary, mine: review, reviews: [review, ...previous.reviews.filter(item => item.id !== review.id)] }));
      setReviewNotice('Your review is saved — thank you.');
    } catch (failure) {
      setReviewError(failure?.message || 'Could not save your review. Please try again.');
    } finally { setSaving(false); }
  };

  const removeReview = async () => {
    setSaving(true); setReviewError(''); setReviewNotice('');
    try {
      const { summary } = await deleteReview(course.id);
      setReviews(previous => ({ summary, mine: null, reviews: previous.reviews.filter(item => item.id !== previous.mine?.id) }));
      setRating(0);
      setComment('');
      setReviewNotice('Your review was removed.');
    } catch (failure) {
      setReviewError(failure?.message || 'Could not remove your review. Please try again.');
    } finally { setSaving(false); }
  };

  const reviewCount = reviews.summary.count;
  const saved = (progress.savedCourses || []).includes(course.id);

  return <>
    <button className="back-link" onClick={() => go('Courses')}>← All courses</button>
    <div className="detail-hero">
      <div className={`detail-icon ${course.color}`}>{React.createElement(course.icon, { size: 34 })}</div>
      <div className="detail-copy">
        <div className="course-meta"><span className="category-tag">{course.category.toUpperCase()}</span><span className="level-tag">{course.level}</span></div>
        <h1>{course.title}</h1><p>{course.description}</p>{course.custom && <p className="course-instructor">Taught by <strong>{course.instructorName}</strong>{course.status === 'draft' ? ' · Draft preview' : ''}</p>}
        <div className="detail-facts"><span><BookOpen size={15}/>{course.lessons} lessons</span><span><Clock3 size={15}/>{formatMinutes(getCourseMinutes(course))}</span><span><Zap size={15}/>{course.xpAvailable} XP available</span>{course.rating?.count ? <span className="detail-rating"><Star size={15} fill="currentColor"/>{course.rating.average.toFixed(1)} <small>({course.rating.count} review{course.rating.count === 1 ? '' : 's'})</small></span> : null}</div>
      </div>
      {isCourseCompleted
        ? <button className="button button-primary" onClick={() => go('Certificate')}><Award size={15}/> View certificate</button>
        : <div className="detail-actions">{!enrolled && <button className="button button-secondary" onClick={() => onEnroll(course)}>Enroll</button>}{enrolled && !completedCount && <span className="enrolled-badge"><Check size={13}/> Enrolled</span>}<button className="button button-primary" onClick={() => startLearning(nextLesson, course)}><Play size={15} fill="currentColor"/> {completedCount ? 'Continue learning' : 'Start learning'}</button><button className={`button button-secondary ${saved ? 'saved-button' : ''}`} aria-pressed={saved} onClick={() => onToggleSave(course)}>{saved ? <BookmarkCheck size={15}/> : <Bookmark size={15}/>} {saved ? 'Saved' : 'Save for later'}</button></div>}
    </div>
    <div className="panel syllabus-panel">
      <div className="section-header"><div><h2>Course syllabus</h2><p>Your progress updates when you complete a lesson or pass the final quiz.</p></div><span className="syllabus-progress">{percent}% complete</span></div>
      <Progress value={percent}/>
      {timedQuiz && <div className="timed-quiz-note" role="note">
        <Timer size={16}/>
        <span><strong>Timed final quiz.</strong> You get {QUIZ_SECONDS} seconds per question. The countdown starts when you open the quiz.</span>
      </div>}
      <div className="study-plan-panel">
        <label className="study-plan-label" htmlFor="course-target"><CalendarClock size={16}/><strong>Finish by</strong></label>
        <input id="course-target" type="date" value={target} min={localDateKey()} onChange={event => onSetTarget(course.key, event.target.value)}/>
        {target && <button type="button" className="text-button" onClick={() => onSetTarget(course.key, '')}>Clear target</button>}
        <span className={`study-plan-pace ${pace?.overdue ? 'plan-overdue' : ''}`}>{pace ? pace.label : 'Set a date and LearnXP works out the weekly pace for you.'}</span>
      </div>
      <div className="lesson-list">
        {syllabus.map((lesson, index) => {
          const done = isDone(lesson);
          return <button className="lesson-row lesson-current" key={lesson} onClick={() => startLearning(lesson, course)}>
            <span className={`lesson-status ${done ? 'complete' : 'current'}`}>{done ? <Check size={15}/> : <Play size={13} fill="currentColor"/>}</span>
            <span className="lesson-number">{String(index + 1).padStart(2, '0')}</span>
            <span className="lesson-title">{lesson}</span>
            <span className={`lesson-state ${done ? 'state-complete' : 'state-current'}`}>{done ? 'Completed' : lesson === FINAL_QUIZ ? 'Start quiz' : 'Available now'}</span>
            <ArrowRight size={16} className="lesson-chevron"/>
          </button>;
        })}
      </div>
      <p className="syllabus-note">{isCourseCompleted ? 'Congratulations! You passed the quiz and completed this course.' : `Complete every lesson and pass the final quiz (at least ${passScore}/${getContent(course).quiz.length}) to finish this course and earn your certificate.`}</p>
    </div>

    <div className="panel reviews-panel">
      <div className="section-header">
        <div><h2>Learner reviews</h2><p>{reviewCount ? `${reviewCount} learner${reviewCount === 1 ? '' : 's'} rated this course` : 'No ratings yet — be the first to review it.'}</p></div>
        {reviews.summary.average != null && <div className="review-score"><strong>{reviews.summary.average.toFixed(1)}</strong><Stars value={reviews.summary.average}/><span>out of 5</span></div>}
      </div>

      {reviewError && <p className="review-note review-note-error" role="alert">{reviewError}</p>}
      {reviewNotice && <p className="review-note" role="status">{reviewNotice}</p>}

      {reviewsLoading
        ? <p className="review-empty">Loading reviews…</p>
        : reviews.reviews.length === 0
          ? <p className="review-empty">No reviews yet. Once you finish a lesson, your rating helps the next learner decide.</p>
          : <ul className="review-list">{reviews.reviews.map(review => <li className="review-item" key={review.id}>
            <div className="review-head"><strong>{review.author.name}</strong><Stars value={review.rating} size={13}/><span>{new Date(review.updatedAt).toLocaleDateString()}</span></div>
            {review.comment && <p>{review.comment}</p>}
          </li>)}</ul>}

      {enrolled
        ? <form className="review-form" onSubmit={submitReview}>
          <div className="review-form-title">{reviews.mine ? 'Your review' : 'Rate this course'}</div>
          <div className="star-picker" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map(n => <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n === 1 ? '' : 's'}`} className={`star-button ${n <= rating ? 'star-picked' : ''}`} onClick={() => setRating(n)}>
              <Star size={22} fill={n <= rating ? 'currentColor' : 'none'}/>
            </button>)}
          </div>
          <label className="review-label" htmlFor={`review-comment-${course.id}`}>Comment <span>(optional)</span>
            <textarea id={`review-comment-${course.id}`} rows={3} maxLength={600} value={comment} onChange={event => setComment(event.target.value)} placeholder="What worked, what could be clearer?"/>
          </label>
          <div className="review-actions">
            <button className="button button-primary" type="submit" disabled={!rating || saving}>{saving ? 'Saving…' : reviews.mine ? 'Update review' : 'Post review'}</button>
            {reviews.mine && <button className="text-button" type="button" onClick={removeReview} disabled={saving}><Trash2 size={14}/> Delete</button>}
          </div>
        </form>
        : <p className="review-empty">Complete a lesson in this course to leave a review.</p>}
    </div>
  </>;
}
