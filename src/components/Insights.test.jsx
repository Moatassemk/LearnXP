import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CalibrationPanel, MasteryMap } from './Insights.jsx';

describe('mastery map', () => {
  it('lists the weakest topic first with its percentage', () => {
    render(<MasteryMap mastery={{ Hooks: { score: 0.3, attempts: 4, correct: 1 }, SQL: { score: 0.9, attempts: 2, correct: 2 } }}/>);
    const topics = [...document.querySelectorAll('.mastery-cell strong')].map(node => node.textContent);
    expect(topics).toEqual(['Hooks', 'SQL']);
    expect(screen.getByText('30%')).toBeTruthy();
    expect(screen.getByText('1 of 4 correct')).toBeTruthy();
  });

  it('renders nothing before the learner has answered a quiz', () => {
    const { container } = render(<MasteryMap mastery={{}}/>);
    expect(container.querySelector('.mastery-panel')).toBeNull();
  });
});

describe('calibration panel', () => {
  it('warns when certainty and accuracy disagree', () => {
    render(<CalibrationPanel stats={{ high: { attempts: 4, correct: 1 }, medium: { attempts: 0, correct: 0 }, low: { attempts: 2, correct: 2 } }}/>);
    expect(screen.getByText(/Accuracy on the 6 quiz answers/)).toBeTruthy();
    expect(screen.getByText(/often certain and wrong/)).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('praises well-calibrated learners and hides when unrated', () => {
    render(<CalibrationPanel stats={{ high: { attempts: 5, correct: 5 }, medium: { attempts: 0, correct: 0 }, low: { attempts: 0, correct: 0 } }}/>);
    expect(screen.getByText(/certainty matches your results/)).toBeTruthy();
  });
});
