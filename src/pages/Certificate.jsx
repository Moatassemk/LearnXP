import React, { useEffect, useState } from 'react';
import { Award, BadgeCheck, Linkedin, Link2, Printer, Zap } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { fetchMyCertificate } from '../services/certificates.js';
import { routeToHash } from '../router.js';

export function Certificate({ go, user, course, completedAt, completed }) {
  const [openedAt] = useState(() => Date.now());           // fallback date, fixed when the page opens
  const [token, setToken] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!completed) return undefined;
    let active = true;
    fetchMyCertificate(course.id).then(data => { if (active) setToken(data.token); }).catch(() => { /* the certificate still prints */ });
    return () => { active = false; };
  }, [completed, course.id]);
  if (!completed) {
    return <>
      <PageHeading eyebrow="CERTIFICATE" title="Certificate not available yet" subtitle="Complete every lesson and pass the final quiz to earn it." />
      <button className="button button-primary" onClick={() => go('Course Details')}>Back to {course.title}</button>
    </>;
  }
  const issued = new Date(completedAt || openedAt);
  const date = issued.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const verifyUrl = token ? `${window.location.origin}${routeToHash({ page: 'Verify', token })}` : '';
  const linkedInUrl = verifyUrl
    ? `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(course.title)}&organizationName=LearnXP&issueYear=${issued.getFullYear()}&issueMonth=${issued.getMonth() + 1}&certUrl=${encodeURIComponent(verifyUrl)}&certId=${encodeURIComponent(token)}`
    : '';
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(verifyUrl); setCopied(true); } catch { setCopied(false); }
  };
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
    {token && <div className="certificate-verify">
      <BadgeCheck size={16}/>
      <span>Anyone can check this certificate against LearnXP’s signed record.</span>
      <div className="certificate-share">
        <a className="button button-secondary" href={routeToHash({ page: 'Verify', token })} target="_blank" rel="noreferrer">Open verification page</a>
        <a className="button button-secondary" href={linkedInUrl} target="_blank" rel="noreferrer"><Linkedin size={15}/> Add to LinkedIn</a>
        <button type="button" className="button button-secondary" onClick={copyLink}><Link2 size={15}/> {copied ? 'Link copied' : 'Copy verification link'}</button>
      </div>
    </div>}
  </>;
}
