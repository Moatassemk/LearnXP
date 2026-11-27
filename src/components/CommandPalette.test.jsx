import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CommandPalette, searchAll } from './CommandPalette.jsx';
import { courses } from '../data/learningData.js';

const labels = () => [...document.querySelectorAll('.command-copy strong')].map(node => node.textContent);

describe('CommandPalette', () => {
  it('lists pages first, then courses and their lessons', () => {
    const hits = searchAll('', courses);
    expect(hits[0].kind).toBe('Page');
    expect(hits.some(hit => hit.kind === 'Course')).toBe(true);
    expect(searchAll('react', courses).some(hit => hit.label === 'React Fundamentals')).toBe(true);
  });

  it('filters as you type and opens the highlighted result with Enter', () => {
    const go = vi.fn();
    const onClose = vi.fn();
    render(<CommandPalette onClose={onClose} courses={courses} go={go}/>);

    fireEvent.change(screen.getByLabelText(/Search courses, lessons and pages/i), { target: { value: 'leaderboard' } });
    expect(labels()).toEqual(['Leaderboard']);

    fireEvent.keyDown(screen.getByLabelText(/Search courses, lessons and pages/i), { key: 'Enter' });
    expect(go).toHaveBeenCalledWith('Leaderboard');
    expect(onClose).toHaveBeenCalled();
  });

  it('moves the highlight with the arrow keys and opens a lesson', () => {
    const go = vi.fn();
    render(<CommandPalette onClose={() => {}} courses={courses} go={go}/>);
    const input = screen.getByLabelText(/Search courses, lessons and pages/i);

    fireEvent.change(input, { target: { value: 'jsx' } });
    const results = document.querySelectorAll('.command-result');
    expect(results.length).toBeGreaterThan(0);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(document.querySelectorAll('.command-active')).toHaveLength(1);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(go).toHaveBeenCalled();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<CommandPalette onClose={onClose} courses={courses} go={() => {}}/>);
    fireEvent.keyDown(screen.getByLabelText(/Search courses, lessons and pages/i), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('offers the teacher studio only to teachers', () => {
    expect(searchAll('teach', courses, { isInstructor: false })).toHaveLength(0);
    expect(searchAll('teach', courses, { isInstructor: true })[0].label).toBe('Teach studio');
  });
});
