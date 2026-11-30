import React from 'react';
import { BookOpen, Zap, Search, ArrowRight, SlidersHorizontal, Star, Timer } from 'lucide-react';
import { PageHeading, Progress } from '../components/Common.jsx';
import { getCourseProgress, isEnrolled } from '../utils/progress.js';

export function Courses({ courses, filter, setFilter, status = 'All', setStatus, query, openCourse, progress: learning, hasMore = false, loadingMore = false, loadMore }) {
  const categories = ['All', 'Programming', 'Web Development', 'Database', ...new Set(courses.map(course => course.category).filter(category => !['Programming', 'Web Development', 'Database'].includes(category)))];
  const statuses = ['All', 'Saved', 'Enrolled', 'Not started', 'In progress', 'Completed'];
  const visible = courses.filter(course => {
    const matchesCategory = filter === 'All' || course.category === filter;
    const matchesQuery = `${course.title} ${course.category} ${course.description}`.toLowerCase().includes(query.toLowerCase().trim());
    const progress = getCourseProgress(course, learning);
    const matchesStatus = status === 'All' || (status === 'Saved' && (learning.savedCourses || []).includes(course.id)) || (status === 'Enrolled' && isEnrolled(course, learning)) || (status === 'Not started' && progress === 0) || (status === 'In progress' && progress > 0 && progress < 100) || (status === 'Completed' && progress === 100);
    return matchesCategory && matchesQuery && matchesStatus;
  });

  const clearFilters = () => { setFilter('All'); setStatus('All'); };

  return <>
    <PageHeading eyebrow="YOUR LEARNING LIBRARY" title="Explore courses" subtitle="Build real skills, one lesson at a time." />
    <div className="course-toolbar course-toolbar-enhanced">
      <div className="course-filter-groups">
        <div className="filter-group"><span className="filter-label">CATEGORY</span><div className="filter-pills">{categories.map(category => <button className={`filter-pill ${filter === category ? 'selected' : ''}`} key={category} onClick={() => setFilter(category)}>{category}</button>)}</div></div>
        <div className="filter-group"><span className="filter-label"><SlidersHorizontal size={12}/> PROGRESS</span><div className="filter-pills">{statuses.map(value => <button className={`filter-pill ${status === value ? 'selected' : ''}`} key={value} onClick={() => setStatus(value)}>{value}</button>)}</div></div>
      </div>
      <span className="results-count">{visible.length} {visible.length === 1 ? 'course' : 'courses'}</span>
    </div>
    <div className="courses-grid">{visible.map(course => {
      const Icon = course.icon;
      const progress = getCourseProgress(course, learning);
      const statusLabel = progress === 100 ? 'Completed' : progress > 0 ? 'In progress' : 'Not started';
      return <article className="course-card" key={course.id}>
        <div className={`course-card-art ${course.color}`}><div className="course-card-icon"><Icon size={28}/></div><span className="level-tag">{course.level}</span></div>
        <div className="course-card-body"><span className="category-tag">{course.category.toUpperCase()}</span><h3>{course.title}</h3>{course.custom && <small className="course-instructor">By {course.instructorName}{course.status === 'draft' ? ' · Draft (only you can see this)' : ''}</small>}<p>{course.description}</p>
          <div className="course-card-meta"><span><BookOpen size={14}/>{course.lessons} lessons</span><span><Zap size={14}/>{course.xpAvailable ?? course.lessons * 50} XP</span>{course.settings?.quizTimer ? <span className="course-timed" title="The final quiz is timed"><Timer size={14}/>Timed quiz</span> : null}{course.rating?.count ? <span className="course-rating" title={`${course.rating.count} learner${course.rating.count === 1 ? '' : 's'} rated this course`}><Star size={13} fill="currentColor"/>{course.rating.average.toFixed(1)} <small>({course.rating.count})</small></span> : null}</div>
          <div className="course-progress-row"><Progress value={progress}/><span>{progress}%</span></div>
          <div className="course-card-footer"><span className={`course-status status-${progress === 100 ? 'done' : progress > 0 ? 'active' : 'new'}`}><i/>{statusLabel}</span><button className={`button ${progress > 0 ? 'button-primary' : 'button-secondary'} full-button`} onClick={() => openCourse(course)}>{progress === 100 ? 'Review course' : progress > 0 ? 'Continue course' : 'View course'} <ArrowRight size={15}/></button></div>
        </div>
      </article>;
    })}</div>
    {hasMore && <div className="load-more-row"><button type="button" className="button button-secondary" disabled={loadingMore} onClick={loadMore}>{loadingMore ? 'Loading courses…' : 'Load more courses'}</button></div>}
    {visible.length === 0 && <div className="empty-state"><Search size={28}/><h3>No courses found</h3><p>Try changing your search or filters to find what you’re looking for.</p><button className="button button-secondary" onClick={() => { clearFilters(); }}>Clear filters</button></div>}
  </>;
}
