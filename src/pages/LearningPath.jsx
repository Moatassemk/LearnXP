import React from 'react';
import { ArrowRight, BookOpen, Check, CircleHelp, LockKeyhole, Map, Play, Sparkles, Trophy } from 'lucide-react';
import { FINAL_QUIZ, getContent, getLessonContent } from '../data/courseContent.js';
import { PageHeading, Progress } from '../components/Common.jsx';
import { getCourseProgress, lessonKey, quizPassed } from '../utils/progress.js';

// Short descriptions written for the React path; other courses use the first sentence of each lesson's introduction.
const REACT_DETAILS = ['Learn the React essentials', 'Create reusable UI pieces', 'Write UI with JSX', 'Pass data between components', 'Handle state and user events', 'Explore built-in Hooks', 'Build controlled forms'];
const shorten = (text, max = 70) => { const first = String(text).split(/(?<=[.!?])\s/)[0]; return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first; };
const detailFor = (course, title, index) => (course.id === 'react' ? REACT_DETAILS[index] : null) || shorten(getLessonContent(course, title).lead) || 'Practise what you learn';

export function LearningPath({ go, startLearning, course, courses, progress, onSelectCourse }) {
  const Icon = course.icon;
  const done = (title) => progress.completedLessons.includes(lessonKey(course.key, title));
  const quizDone = quizPassed(course, progress);
  const courseDone = progress.completedCourses.includes(course.key);
  const percent = getCourseProgress(course, progress);
  const nextLesson = course.lessonTitles.find(title => !done(title)) || FINAL_QUIZ;
  const anyDone = course.lessonTitles.some(done);

  // The first unfinished lesson is "active"; the rest stay open so learners can jump around.
  const steps = course.lessonTitles.map((title, index) => ({
    title, detail: detailFor(course, title, index), lessonTitle: title,
    state: done(title) ? 'complete' : title === nextLesson ? 'active' : 'available', icon: done(title) ? Check : Play,
  }));
  const questionCount = getContent(course).quiz.length;
  steps.push({ title: FINAL_QUIZ, detail: `${questionCount} questions · earn XP`, state: quizDone ? 'complete' : nextLesson === FINAL_QUIZ ? 'active' : 'available', icon: CircleHelp, lessonTitle: FINAL_QUIZ });
  steps.push({ title: 'Course Achievement', detail: 'Pass the quiz to complete the course', state: courseDone ? 'complete' : 'locked', icon: Trophy });

  return <>
    <PageHeading eyebrow="YOUR PERSONAL ROADMAP" title={<>Your Learning <span className="wave">🗺️</span> Path</>} subtitle="One step at a time. Build skills, earn XP, and unlock your next milestone.">
      <button className="button button-secondary" onClick={() => go('Courses')}><BookOpen size={16}/> Explore courses</button>
    </PageHeading>

    {courses.length > 1 && <div className="path-course-picker" role="group" aria-label="Choose a course">{courses.map(item => <button type="button" key={item.id} className={`filter-pill ${item.id === course.id ? 'selected' : ''}`} aria-pressed={item.id === course.id} onClick={() => onSelectCourse(item)}>{item.title}</button>)}</div>}

    <section className="path-hero panel">
      <div className="path-hero-art"><div className="path-orbit path-orbit-a"/><div className="path-orbit path-orbit-b"/><div className="path-hero-icon"><Icon size={34}/></div><span className="path-spark path-spark-one">✦</span><span className="path-spark path-spark-two">✧</span></div>
      <div className="path-hero-copy"><div className="course-meta"><span className="category-tag purple-tag">{course.category.toUpperCase()}</span><span className="level-tag">{course.level}</span></div><h2>{course.title}</h2><p>{course.description}</p><div className="path-progress-label"><span>Path progress</span><strong>{percent}%</strong></div><Progress value={percent}/><div className="path-hero-meta"><span><Map size={14}/> {steps.length} milestones</span><span>{progress.xp.toLocaleString()} XP earned</span></div></div>
      <div className="path-hero-action">{courseDone ? <div className="path-finished"><Trophy size={23}/><strong>Path completed!</strong><span>Great work, learner.</span></div> : <button className="button button-primary" onClick={() => startLearning(nextLesson, course)}>{!anyDone && !quizDone ? 'Start path' : nextLesson === FINAL_QUIZ ? 'Take the final quiz' : 'Continue path'} <ArrowRight size={16}/></button>}</div>
    </section>

    <section className="path-roadmap panel">
      <div className="section-header"><div><h2>Your milestones</h2><p>Follow the path from your first concept to course completion.</p></div><span className="path-step-count">{steps.filter(s => s.state === 'complete').length} / {steps.length} done</span></div>
      <div className="path-step-list">
        {steps.map((step, index) => {
          const StepIcon = step.icon;
          const available = step.state === 'active' || step.state === 'available';
          const complete = step.state === 'complete';
          const locked = step.state === 'locked';
          const action = step.lessonTitle && !locked ? () => startLearning(step.lessonTitle, course) : null;
          return <div className={`path-step ${complete ? 'path-step-complete' : available ? 'path-step-active' : 'path-step-locked'}`} key={step.title}>
            <div className="path-step-rail"><span className="path-step-node">{complete ? <Check size={17}/> : locked ? <LockKeyhole size={15}/> : <StepIcon size={17}/>}</span>{index < steps.length - 1 && <span className="path-step-line"/>}</div>
            <div className="path-step-card"><div className="path-step-copy"><span className="path-step-eyebrow">MILESTONE {String(index + 1).padStart(2, '0')}</span><h3>{step.title}</h3><p>{step.detail}</p></div><span className={`path-state-badge ${complete ? 'path-state-done' : available ? 'path-state-now' : ''}`}>{complete ? 'Completed' : step.state === 'active' ? 'Available now' : available ? 'Ready to start' : 'Locked'}</span>{action && <button className="path-step-action" onClick={action} aria-label={`Open ${step.title}`}><ArrowRight size={17}/></button>}</div>
          </div>;
        })}
      </div>
      <div className="path-note"><Sparkles size={17}/><p><strong>Your full roadmap is ready.</strong> Each lesson has its own content and progress tracking. Complete the lessons and pass the final quiz to finish the course.</p></div>
    </section>
    <div className="path-footer-actions"><button className="text-button" onClick={() => go('Course Details')}>View full syllabus <ArrowRight size={15}/></button><button className="text-button" onClick={() => go('Achievements')}>View achievements <Trophy size={15}/></button></div>
  </>;
}
