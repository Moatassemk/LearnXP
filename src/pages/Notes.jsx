import React, { useMemo, useState } from 'react';
import { ArrowRight, Bookmark, Download, Search, StickyNote } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';

// Notes and bookmarks are stored under the same "courseKey: lesson" keys the rest of the app uses.
const splitKey = (key) => {
  const at = key.indexOf(': ');
  return at === -1 ? { courseKey: key, lesson: '' } : { courseKey: key.slice(0, at), lesson: key.slice(at + 2) };
};

export function Notes({ progress, courses = [], go }) {
  const [query, setQuery] = useState('');

  const entries = useMemo(() => {
    const byKey = new Map(courses.map(course => [course.key, course]));
    const describe = (key) => {
      const { courseKey, lesson } = splitKey(key);
      const course = byKey.get(courseKey);
      return { lesson, courseTitle: course?.title || courseKey, courseId: course?.id };
    };
    const notes = Object.entries(progress.notes || {}).map(([key, text]) => ({
      id: `note:${key}`, kind: 'note', key, text, ...describe(key),
    }));
    const bookmarks = (progress.bookmarks || []).map(key => ({
      id: `bookmark:${key}`, kind: 'bookmark', key, text: '', ...describe(key),
    }));
    return [...notes, ...bookmarks];
  }, [progress.notes, progress.bookmarks, courses]);

  const needle = query.trim().toLowerCase();
  const visible = needle
    ? entries.filter(entry => `${entry.courseTitle} ${entry.lesson} ${entry.text}`.toLowerCase().includes(needle))
    : entries;

  const exportMarkdown = () => {
    const lines = ['# LearnXP study notes', ''];
    for (const entry of entries.filter(item => item.kind === 'note')) {
      lines.push(`## ${entry.courseTitle} — ${entry.lesson}`, '', entry.text, '');
    }
    const bookmarks = entries.filter(item => item.kind === 'bookmark');
    if (bookmarks.length) {
      lines.push('## Bookmarked lessons', '');
      for (const entry of bookmarks) lines.push(`- ${entry.courseTitle} — ${entry.lesson}`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `learnxp-notes-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const open = (entry) => {
    if (!entry.courseId) return;
    go(entry.lesson ? 'Lesson' : 'Course Details', entry.lesson ? { courseId: entry.courseId, lesson: entry.lesson } : { courseId: entry.courseId });
  };

  return <>
    <PageHeading eyebrow="YOUR STUDY NOTES" title="Notes & bookmarks" subtitle="Everything you wrote down or saved, in one searchable place.">
      <button className="button button-secondary" onClick={exportMarkdown} disabled={!entries.length}><Download size={15}/> Export as Markdown</button>
    </PageHeading>
    <label className="notes-search"><Search size={16}/><input aria-label="Search notes and bookmarks" placeholder="Search notes, lessons and courses…" value={query} onChange={event => setQuery(event.target.value)}/></label>
    {!entries.length
      ? <div className="empty-state panel"><StickyNote size={28}/><h3>No notes yet</h3><p>Write a note or bookmark a lesson and it will appear here.</p><button className="button button-primary" onClick={() => go('Courses')}>Browse courses</button></div>
      : !visible.length
        ? <p className="review-empty">No notes or bookmarks match “{query}”.</p>
        : <div className="notes-grid">{visible.map(entry => <article className="panel note-card" key={entry.id}>
          <div className="note-card-head">
            <span className="note-kind">{entry.kind === 'note' ? <StickyNote size={14}/> : <Bookmark size={14}/>} {entry.kind === 'note' ? 'Note' : 'Bookmark'}</span>
            <span className="note-course">{entry.courseTitle}</span>
          </div>
          {entry.lesson && <h3>{entry.lesson}</h3>}
          {entry.text ? <p>{entry.text}</p> : <p className="note-empty">Bookmarked lesson — no note yet.</p>}
          {entry.courseId && <button type="button" className="text-button" onClick={() => open(entry)}>Open {entry.lesson ? 'lesson' : 'course'} <ArrowRight size={14}/></button>}
        </article>)}</div>}
  </>;
}
