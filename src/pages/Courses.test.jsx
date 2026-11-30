import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Courses } from './Courses.jsx';
import { courses } from '../data/learningData.js';
import { createEmptyProgress } from '../state/progressShape.js';

const renderCourses = (items) => render(<Courses
  courses={items}
  filter="All"
  setFilter={vi.fn()}
  status="All"
  setStatus={vi.fn()}
  query=""
  openCourse={vi.fn()}
  progress={createEmptyProgress()}
/>);

describe('course catalog', () => {
  it('marks only timed courses with a visible badge', () => {
    const timed = { ...courses[0], settings: { passPercent: 60, shuffleQuiz: false, quizTimer: true } };
    const untimed = { ...courses[1], settings: { passPercent: 60, shuffleQuiz: false, quizTimer: false } };
    renderCourses([timed, untimed]);

    expect(screen.getAllByText('Timed quiz')).toHaveLength(1);
    expect(screen.getByTitle('The final quiz is timed')).toBeTruthy();
  });
});
