import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseBuilder } from './CourseBuilder.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';

const user = { id: 'dana@example.com', name: 'Dana' };
const type = (element, value) => fireEvent.change(element, { target: { value } });
const click = (name, scope = screen) => fireEvent.click(scope.getByRole('button', { name }));
const step = (name) => click(new RegExp(name, 'i'), within(screen.getByRole('navigation', { name: 'Course builder steps' })));

const apiCourse = (overrides = {}) => ({
  id: 'course-live',
  slug: 'live-course',
  version: 3,
  status: 'published',
  title: 'Live course',
  category: 'Programming',
  level: 'Beginner',
  color: 'purple',
  description: 'A published course with real content in it.',
  objectives: ['One', 'Two'],
  tags: ['demo'],
  settings: { passPercent: 60, shuffleQuiz: false, quizTimer: false },
  lessons: [{ id: 'lesson-a', title: 'First', minutes: 5, lead: 'lead', sections: [{ heading: 'Overview', text: 'body' }], code: '', lang: 'JS', key: 'remember' }],
  quiz: [
    { question: 'Q1?', options: ['a', 'b', 'c', 'd'], correct: 1, explanation: 'because', topic: 'Basics' },
    { question: 'Q2?', options: ['a', 'b', 'c', 'd'], correct: 1, explanation: 'because', topic: 'Basics' },
    { question: 'Q3?', options: ['a', 'b', 'c', 'd'], correct: 1, explanation: 'because', topic: 'Basics' },
  ],
  instructor: { id: user.id, name: user.name },
  counts: { lessons: 1, questions: 3, minutes: 10, xp: 350, milestones: 2 },
  publishedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const setup = (props = {}) => {
  const onSaved = vi.fn(); const go = vi.fn(); const push = vi.fn();
  const utils = render(<CourseBuilder user={user} editingId={props.initialCourse?.id || null} allCourses={[]} onSaved={onSaved} go={go} push={push} {...props} />);
  return { ...utils, onSaved, go, push };
};

describe('CourseBuilder studio', () => {
  beforeEach(() => { window.scrollTo = vi.fn(); signInFake({ id: user.id, name: user.name, role: 'instructor' }); });

  it('starts on course details with publishing blocked until the course is ready', () => {
    setup();
    expect(screen.getByLabelText('Title')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Publish course/ }).disabled).toBe(true);

    step('Review');
    const fixes = screen.getAllByRole('button', { name: 'Fix' });
    expect(fixes.length).toBeGreaterThan(0);
    expect(screen.getByText(/A descriptive title/)).toBeTruthy();
  });

  it('saves a draft and reports the saved course', async () => {
    const { onSaved } = setup();
    type(screen.getByLabelText('Title'), 'Testing with Vitest');
    click(/Save draft/);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(onSaved.mock.calls[0][0]).toMatchObject({ title: 'Testing with Vitest', status: 'draft' });
    expect(fakeState.courses).toHaveLength(1);
  }, 15000);

  it('refuses to save a course without a title', async () => {
    const { onSaved } = setup();
    click(/Save draft/);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/title/i);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('keeps a new lesson open while you type, and reorders lessons', async () => {
    setup();
    step('Curriculum');
    click(/Add lesson/);
    const titles = () => screen.getAllByLabelText('Lesson title');
    expect(titles()).toHaveLength(2);

    const second = titles()[1];
    const card = second.closest('details');
    expect(card.open).toBe(true);
    type(second, 'S'); type(second, 'Second lesson');
    expect(card.open).toBe(true);

    fireEvent.click(screen.getByLabelText('Move lesson 1 down'));
    expect(titles().map(input => input.value)).toEqual(['Second lesson', '']);

    fireEvent.click(screen.getByLabelText('Remove lesson 1'));
    expect(titles()).toHaveLength(1);
    expect(screen.getByLabelText('Remove lesson 1').disabled).toBe(true);
  });

  it('adds sections and remembers the correct quiz option', async () => {
    const { onSaved } = setup();
    type(screen.getByLabelText('Title'), 'Quiz test');

    step('Curriculum');
    type(screen.getByLabelText('Lesson title'), 'First lesson');
    type(screen.getByLabelText('Introduction'), 'An introduction');
    type(screen.getByLabelText('Lesson 1 section 1 text'), 'The explanation');
    click(/Add section/);
    expect(screen.getByLabelText('Lesson 1 section 2 heading')).toBeTruthy();

    step('Assessment');
    const question = screen.getAllByLabelText('Question')[0];
    type(question, 'What is 2 + 2?');
    const radios = screen.getAllByRole('radio', { name: /Option \d is correct/ });
    fireEvent.click(radios[2]);
    expect(radios[2].checked).toBe(true);

    click(/Save draft/);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const saved = onSaved.mock.calls[0][0];
    expect(saved.quiz[0].correct).toBe(2);
    expect(saved.lessons[0].sections).toHaveLength(2);
  }, 15000);

  it('keeps publishing disabled while required checks fail', async () => {
    const { onSaved } = setup();
    type(screen.getByLabelText('Title'), 'Almost ready');
    step('Review');
    const publishes = screen.getAllByRole('button', { name: /Publish course/ });
    expect(publishes.every(button => button.disabled)).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('locks the title and existing lesson titles of a live course', () => {
    const live = apiCourse();
    setup({ initialCourse: live });
    expect(screen.getByLabelText('Title').readOnly).toBe(true);
    step('Curriculum');
    expect(screen.getByLabelText('Lesson title').readOnly).toBe(true);
    expect(screen.getByLabelText('Remove lesson 1').disabled).toBe(true);
  });

  it('publishes a complete course', async () => {
    const { onSaved, push } = setup();
    type(screen.getByLabelText('Title'), 'Complete course');
    type(screen.getByLabelText('Description'), 'A description long enough to publish.');

    step('Curriculum');
    type(screen.getByLabelText('Lesson title'), 'First lesson');
    type(screen.getByLabelText('Introduction'), 'An introduction');
    type(screen.getByLabelText('Lesson 1 section 1 text'), 'The explanation');

    step('Assessment');
    for (const [index, text] of ['Q1?', 'Q2?', 'Q3?'].entries()) {
      const inputs = screen.getAllByLabelText('Question');
      type(inputs[index], text);
      const option = screen.getAllByLabelText(`Question ${index + 1} option 1`)[0];
      type(option, 'Right answer');
      type(screen.getAllByLabelText(`Question ${index + 1} option 2`)[0], 'Wrong answer');
    }

    step('Review');
    const publishes = screen.getAllByRole('button', { name: /Publish course/ });
    expect(publishes.every(button => !button.disabled)).toBe(true);
    fireEvent.click(publishes[publishes.length - 1]);

    await waitFor(() => expect(onSaved).toHaveBeenCalled(), { timeout: 8000 });
    expect(fakeState.courses[0].status).toBe('published');
    expect(push).toHaveBeenCalled();
  }, 20000);

  it('saves the timed-attempts toggle with the course', async () => {
    const { onSaved } = setup();
    type(screen.getByLabelText('Title'), 'Timed course');
    step('Assessment');
    const toggle = screen.getByLabelText(/Require timed attempts/);
    expect(toggle.checked).toBe(false);
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);

    await waitFor(() => expect(onSaved.mock.calls.at(-1)?.[0].settings.quizTimer).toBe(true), { timeout: 5000 });
    expect(fakeState.courses[0].settings.quizTimer).toBe(true);
  }, 15000);

  it('autosaves a few moments after you stop typing', async () => {
    const { onSaved } = setup();
    type(screen.getByLabelText('Title'), 'Autosaved course');
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(fakeState.courses[0].title).toBe('Autosaved course');
  }, 15000);

  it('imports a course file and clears the previous import error', async () => {
    setup();
    step('Review');
    const fileInput = document.querySelector('input[type="file"]');
    const upload = (name, text) => fireEvent.change(fileInput, { target: { files: [new File([text], name, { type: 'application/json' })] } });

    upload('bad.json', 'not json');
    expect((await screen.findByRole('alert')).textContent).toMatch(/not valid JSON/i);

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    upload('course.json', JSON.stringify({
      format: 'LearnXP-course', version: 1, course: {
        title: 'Imported course', category: 'Programming', level: 'Beginner', color: 'purple', description: '', objectives: [], tags: [],
        settings: { passPercent: 60 }, lessons: [{ title: 'Imported lesson', minutes: 5, sections: [{ heading: 'Overview', text: '' }], media: [] }], quiz: [],
      },
    }));

    await waitFor(() => expect(screen.getByLabelText('Title').value).toBe('Imported course'));
    expect(screen.queryByRole('alert')).toBeNull();
  }, 15000);

  it('keeps the course on the server when saving twice', async () => {
    const { onSaved } = setup();
    type(screen.getByLabelText('Title'), 'One course only');
    click(/Save draft/);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    type(screen.getByLabelText('Description'), 'Now with a description.');
    click(/Save draft/);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(2));
    expect(fakeState.courses).toHaveLength(1);
  }, 15000);
});

describe('studio accessibility', () => {
  beforeEach(() => { signInFake({ id: user.id, name: user.name, role: 'instructor' }); });
  it('labels every step and marks the current one', () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Course builder steps' });
    expect(within(nav).getAllByRole('button')).toHaveLength(4);
    expect(within(nav).getByRole('button', { name: /Course details/ }).getAttribute('aria-current')).toBe('step');
  });
});
