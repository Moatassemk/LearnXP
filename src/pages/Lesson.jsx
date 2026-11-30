import React from 'react';
import { BookOpen, Check, ArrowRight, Play, Star, Clock3, Bookmark } from 'lucide-react';
import { Progress } from '../components/Common.jsx';
import { FINAL_QUIZ, getSyllabus, getLessonContent } from '../data/courseContent.js';
import { lessonKey } from '../utils/progress.js';
import { LessonQA } from '../components/LessonQA.jsx';
import { AiTutor } from '../components/AiTutor.jsx';

export function Lesson({ course, lessonTitle, done, setDone, go, completedLessons = [], notes = {}, bookmarks = [], onNoteChange = () => {}, onToggleBookmark = () => {}, onOpenLesson = () => {} }) {
  const syllabus = getSyllabus(course);
  const content = getLessonContent(course, lessonTitle);
  const currentKey = lessonKey(course.key, lessonTitle);
  const isDone = done || completedLessons.includes(currentKey);
  const courseDoneCount = course.lessonTitles.filter(title => completedLessons.includes(lessonKey(course.key, title))).length;
  const percent = Math.round(courseDoneCount / course.lessons * 100);
  const isQuiz = lessonTitle === FINAL_QUIZ;
  const bookmarked = bookmarks.includes(currentKey);
  return <>
    <div className="lesson-topline"><button className="back-link" onClick={() => go('Course Details')}>← {course.title}</button><span>Lesson <b>{String(syllabus.indexOf(lessonTitle) + 1).padStart(2, '0')} of {String(syllabus.length).padStart(2, '0')}</b></span></div>
    <div className="lesson-layout"><article className="lesson-content">
      <div className="eyebrow">{content.module}</div><h1>{lessonTitle}</h1><p className="lesson-lead">{content.lead}</p>
      {content.sections.map(([heading, paragraph]) => <section key={heading}><h2>{heading}</h2><p>{paragraph}</p></section>)}
      {content.code && <div className="code-block"><div className="code-top"><span><i/> <i/> <i/></span><span>{content.file}</span><span>{content.lang || 'CODE'}</span></div><pre><code>{content.code}</code></pre></div>}
      {content.media?.filter(item => item.url).map((item, index) => <section className="lesson-media" key={`${item.url}-${index}`}>
        {item.type === 'image' ? <img src={item.url} alt={item.title || `Lesson illustration ${index + 1}`} loading="lazy"/>
          : item.type === 'video' ? <video controls preload="metadata" src={item.url}>{item.title}</video>
            : <a className="lesson-media-link" href={item.url} target="_blank" rel="noreferrer"><BookOpen size={16}/>{item.title || item.url}</a>}
        {item.title && item.type !== 'link' && <small>{item.title}</small>}
      </section>)}
      {content.key && <div className="key-concept"><div><Star size={17}/></div><div><strong>Key concept</strong><p>{content.key}</p></div></div>}
      <div className="lesson-footer"><button className="button button-secondary" onClick={() => go('Course Details')}>Back to syllabus</button>
        {isQuiz ? <button className="button button-primary" onClick={() => go('Quiz')}>Start final quiz <ArrowRight size={16}/></button> : <button className="button button-primary" onClick={() => { setDone(lessonTitle); go('Course Details'); }}>{isDone ? 'Lesson completed ✓' : 'Complete lesson'} <ArrowRight size={16}/></button>}
      </div>
      {!isQuiz && <LessonQA key={lessonTitle} courseId={course.id} lessonTitle={lessonTitle}/>}
      {!isQuiz && <AiTutor courseId={course.id} lessonTitle={lessonTitle}/>}
    </article><aside className="lesson-aside">
      <div className="panel lesson-progress-card"><span className="eyebrow">YOUR PROGRESS</span><div className="aside-progress-number">{percent}% <span>complete</span></div><Progress value={percent}/><p>{courseDoneCount} of {course.lessons} lessons completed</p><div className="lesson-time"><Clock3 size={14}/> {content.duration}</div></div>
      <div className="panel lesson-outline"><h3>In this course</h3>{syllabus.map((l) => { const isCurrent = l === lessonTitle; const isLessonDone = completedLessons.includes(lessonKey(course.key, l)); return <button key={l} aria-current={isCurrent ? 'step' : undefined} className={`outline-item ${isCurrent ? 'outline-active' : ''}`} onClick={() => onOpenLesson(l)}><span>{isLessonDone ? <Check size={13}/> : isCurrent ? <Play size={12}/> : <BookOpen size={12}/>}</span><div><strong>{l}</strong><small>{isLessonDone ? 'Completed' : isCurrent ? 'Current lesson' : bookmarks.includes(lessonKey(course.key, l)) ? 'Bookmarked' : 'Available'}</small></div></button>; })}</div>
      <div className="panel lesson-notes">
        <div className="lesson-notes-head"><h3>My notes</h3><button type="button" className={`bookmark-button ${bookmarked ? 'bookmark-on' : ''}`} aria-pressed={bookmarked} onClick={() => onToggleBookmark(currentKey)}><Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'}/> {bookmarked ? 'Bookmarked' : 'Bookmark'}</button></div>
        <textarea aria-label={`Notes for ${lessonTitle}`} maxLength={2000} placeholder="Write what you want to remember…" value={notes[currentKey] || ''} onChange={(event) => onNoteChange(currentKey, event.target.value)}/>
        <small>Saved automatically to your account.</small>
      </div>
    </aside></div>
  </>;
}
