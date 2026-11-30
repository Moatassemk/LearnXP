import React, { useMemo, useState } from 'react';
import { Bell, BookOpen, CornerDownLeft, LayoutDashboard, Map as MapIcon, Medal, Search, Settings, UserRound, Trophy, GraduationCap, MessagesSquare, Users, Sparkles } from 'lucide-react';
import { courses as builtInCourses } from '../data/learningData.js';

// A real jump-to-anything palette: courses, individual lessons and pages, driven entirely from the keyboard.
// It never leaves the app (no fetching), so it feels instant and works offline like the rest of the shell.
const PAGES = [
  { page: 'Dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { page: 'Courses', label: 'Explore courses', icon: BookOpen },
  { page: 'Learning Path', label: 'Learning path', icon: MapIcon },
  { page: 'Achievements', label: 'Achievements', icon: Trophy },
  { page: 'Leaderboard', label: 'Leaderboard', icon: Medal },
  { page: 'Cohorts', label: 'Cohorts', icon: Users },
  { page: 'Community', label: 'Community', icon: MessagesSquare },
  { page: 'Chat', label: 'Live chat', icon: MessagesSquare },
  { page: 'Premium', label: 'Premium', icon: Sparkles },
  { page: 'Notifications', label: 'Notifications', icon: Bell },
  { page: 'Profile', label: 'Profile', icon: UserRound },
  { page: 'Settings', label: 'Settings', icon: Settings },
];

export function searchAll(query, courses = [], { isInstructor = false, limit = 20 } = {}) {
  const text = query.trim().toLowerCase();
  const match = (...values) => !text || values.join(' ').toLowerCase().includes(text);
  const hits = [];

  for (const course of courses) {
    if (!match(course.title, course.category, course.level)) continue;
    hits.push({
      id: `course-${course.id}`, kind: 'Course', label: course.title, hint: `${course.category} · ${course.lessons} lessons`,
      icon: course.icon, run: (go) => go('Course Details', { courseId: course.id }),
    });
  }

  for (const course of courses) {
    for (const lesson of course.lessonTitles || []) {
      if (!match(lesson, course.title)) continue;
      hits.push({
        id: `lesson-${course.id}-${lesson}`, kind: 'Lesson', label: lesson, hint: course.title, icon: BookOpen,
        run: (go) => go('Lesson', { courseId: course.id, lesson }),
      });
    }
  }

  const pages = isInstructor ? [...PAGES, { page: 'Teach', label: 'Teach studio', icon: GraduationCap }] : PAGES;
  for (const item of pages) {
    if (!match(item.label)) continue;
    hits.push({ id: `page-${item.page}`, kind: 'Page', label: item.label, hint: 'Go to page', icon: item.icon, run: (go) => go(item.page) });
  }

  const weight = { Page: 0, Course: 1, Lesson: 2 };
  return hits.sort((a, b) => weight[a.kind] - weight[b.kind]).slice(0, limit);
}

// Mounted only while it is open, so every opening starts from an empty query without an effect to reset it.
export function CommandPalette({ onClose, courses = builtInCourses, go, isInstructor = false }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const results = useMemo(() => searchAll(query, courses, { isInstructor }), [query, courses, isInstructor]);

  const choose = (result) => {
    if (!result) return;
    onClose();
    result.run(go);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(current => (current + 1) % Math.max(1, results.length)); return; }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(current => (current - 1 + results.length) % Math.max(1, results.length)); return; }
    if (event.key === 'Enter') { event.preventDefault(); choose(results[active]); }
  };

  return <div className="command-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="command-palette" role="dialog" aria-modal="true" aria-label="Search LearnXP">
      <div className="command-input">
        <Search size={17}/>
        <input
          autoFocus
          aria-label="Search courses, lessons and pages"
          placeholder="Search courses, lessons and pages…"
          value={query}
          onChange={event => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={onKeyDown}
        />
        <kbd>esc</kbd>
      </div>
      {results.length === 0
        ? <p className="command-empty">Nothing matches “{query.trim()}”. Try a course title or a lesson name.</p>
        : <ul className="command-results" role="listbox" aria-label="Results">
          {results.map((result, index) => {
            const Icon = result.icon || BookOpen;
            return <li key={result.id} role="option" aria-selected={index === active}>
              <button type="button" className={`command-result ${index === active ? 'command-active' : ''}`} onMouseEnter={() => setActive(index)} onClick={() => choose(result)}>
                <span className="command-icon"><Icon size={16}/></span>
                <span className="command-copy"><strong>{result.label}</strong><small>{result.hint}</small></span>
                <span className="command-kind">{result.kind}</span>
              </button>
            </li>;
          })}
        </ul>}
      <div className="command-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><CornerDownLeft size={12}/> to open</span><span>{results.length} result{results.length === 1 ? '' : 's'}</span></div>
    </div>
  </div>;
}
