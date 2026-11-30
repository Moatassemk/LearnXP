import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Notes } from './Notes.jsx';
import { courses } from '../data/learningData.js';
import { createEmptyProgress, lessonKey } from '../utils/progress.js';

const react = courses[0];
const progress = {
  ...createEmptyProgress(),
  notes: { [lessonKey(react.key, react.lessonTitles[0])]: 'Components return one tree of elements.' },
  bookmarks: [lessonKey(react.key, react.lessonTitles[1])],
};

describe('notes hub', () => {
  it('lists notes and bookmarks with their course and lesson, and opens one', () => {
    const go = vi.fn();
    render(<Notes progress={progress} courses={courses} go={go} />);

    expect(screen.getByText('Components return one tree of elements.')).toBeTruthy();
    expect(screen.getByText(react.lessonTitles[1])).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Open lesson/i })[0]);
    expect(go).toHaveBeenCalledWith('Lesson', { courseId: react.id, lesson: react.lessonTitles[0] });
  });

  it('filters by text and hides entries that do not match', () => {
    render(<Notes progress={progress} courses={courses} go={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Search notes and bookmarks/i), { target: { value: 'one tree' } });
    expect(screen.getByText(/Components return one tree/)).toBeTruthy();
    expect(screen.queryByText(react.lessonTitles[1])).toBeNull();
  });

  it('explains an empty hub instead of showing a blank page', () => {
    render(<Notes progress={createEmptyProgress()} courses={courses} go={() => {}} />);
    expect(screen.getByText(/No notes yet/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export as Markdown/i }).disabled).toBe(true);
  });
});
