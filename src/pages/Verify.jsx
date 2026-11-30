import React, { useEffect, useState } from 'react';
import { Award, BadgeCheck, Zap } from 'lucide-react';
import { verifyCertificate } from '../services/certificates.js';

// Public page: anyone with the link can check a certificate, signed in or not.
export function Verify({ token }) {
  const [state, setState] = useState({ loading: true, certificate: null, error: '' });

  useEffect(() => { document.title = 'Verify certificate · LearnXP'; }, []);

  useEffect(() => {
    let active = true;
    verifyCertificate(token)
      .then(certificate => { if (active) setState({ loading: false, certificate, error: '' }); })
      .catch(error => { if (active) setState({ loading: false, certificate: null, error: error?.message || 'That certificate could not be checked.' }); });
    return () => { active = false; };
  }, [token]);

  return <div className="verify-page">
    <a className="brand verify-brand" href="#/dashboard"><span className="brand-mark"><Zap size={18} fill="currentColor"/></span><span>Learn<span className="brand-xp">XP</span></span></a>
    {state.loading && <div className="panel verify-card" role="status">Checking this certificate…</div>}
    {state.error && <div className="panel verify-card verify-invalid" role="alert">
      <Award size={30}/>
      <h1>This link does not verify</h1>
      <p>{state.error} If someone sent you this link, ask them for a fresh one.</p>
    </div>}
    {state.certificate && <section className="panel verify-card verify-valid" aria-label="Verified certificate">
      <span className="verify-badge"><BadgeCheck size={30}/> Verified by LearnXP</span>
      <p className="certificate-line">This certifies that</p>
      <h1 className="certificate-name">{state.certificate.name}</h1>
      <p className="certificate-line">completed every lesson and passed the final quiz of</p>
      <h2 className="certificate-course">{state.certificate.courseTitle}</h2>
      <div className="verify-facts">
        <span>Awarded on <strong>{state.certificate.issuedAt ? new Date(state.certificate.issuedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : 'an unknown date'}</strong></span>
        {state.certificate.score != null && <span>Final score <strong>{state.certificate.score}%</strong></span>}
      </div>
      <p className="verify-note">This page reads LearnXP’s signed record, not the certificate image.</p>
    </section>}
  </div>;
}
