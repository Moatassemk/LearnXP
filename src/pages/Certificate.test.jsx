import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Certificate } from './Certificate.jsx';
import { courses } from '../data/learningData.js';
import { createEmptyProgress } from '../state/progressShape.js';
import { fakeState, signInFake } from '../test/fakeApi.js';

const course = courses[0];
const me = { id: 'learner@example.com', name: 'Sam Learner', role: 'learner' };

describe('certificate', () => {
  it('offers a verification link once the course is complete', async () => {
    signInFake(me);
    fakeState.progress.set(me.id, { ...createEmptyProgress(), completedCourses: [course.key] });
    render(<Certificate go={() => {}} user={me} course={course} completedAt="2026-01-02T00:00:00.000Z" completed/>);

    const link = await screen.findByRole('link', { name: /Open verification page/ });
    expect(link.getAttribute('href')).toMatch(/^#\/verify\/cert-/);
    expect(screen.getByText(/Anyone can check this certificate/)).toBeTruthy();
    const linkedIn = screen.getByRole('link', { name: /Add to LinkedIn/ });
    expect(linkedIn.getAttribute('href')).toContain('linkedin.com/profile/add');
    expect(linkedIn.getAttribute('href')).toContain(encodeURIComponent('React Fundamentals'));
  });

  it('does not offer a link before completion', () => {
    signInFake(me);
    render(<Certificate go={() => {}} user={me} course={course} completed={false}/>);
    expect(screen.getByText(/Certificate not available yet/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Open verification page/ })).toBeNull();
  });
});
