import React, { useState } from 'react';
import { Award, Printer, Zap } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';

export function Certificate({ go, user, course, completedAt, completed }) {
  const [openedAt] = useState(() => Date.now());           // fallback date, fixed when the page opens
  if (!completed) {
    return <>
      <PageHeading eyebrow="CERTIFICATE" title="Certificate not available yet" subtitle="Complete every lesson and pass the final quiz to earn it." />
      <button className="button button-primary" onClick={() => go('Course Details')}>Back to {course.title}</button>
    </>;
  }
  const date = new Date(completedAt || openedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return <>
    <div className="certificate-actions">
      <button className="back-link" onClick={() => go('Course Details')}>← {course.title}</button>
      <button className="button button-primary" onClick={() => window.print()}><Printer size={15}/> Print or save as PDF</button>
    </div>
    <section className="panel certificate" aria-label={`Certificate of completion for ${course.title}`}>
      <div className="certificate-inner">
        <span className="certificate-brand"><Zap size={16} fill="currentColor"/> LearnXP</span>
        <div className="certificate-seal"><Award size={34}/></div>
        <span className="eyebrow">CERTIFICATE OF COMPLETION</span>
        <p className="certificate-line">This certifies that</p>
        <h1 className="certificate-name">{user?.name || 'Learner'}</h1>
        <p className="certificate-line">has successfully completed all lessons and passed the final quiz of</p>
        <h2 className="certificate-course">{course.title}</h2>
        <p className="certificate-line">{course.level} · {course.category}{course.custom ? ` · Instructor: ${course.instructorName}` : ''}</p>
        <div className="certificate-foot"><span>Awarded on <strong>{date}</strong></span><span>LearnXP prototype · not an accredited qualification</span></div>
      </div>
    </section>
  </>;
}
