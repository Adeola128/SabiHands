import React, { useEffect, useRef, useState } from 'react';
import { findCertificate } from '../lib/certificates';
import type { VerifiedCertificate } from '../lib/certificates';
import { img } from './helpers';
import { Tick } from './parts';

/** Looks up a certificate by its code. Also the whole of the /verify page, where it is the page heading. */
export const CertificateCheck: React.FC<{ asPage?: boolean; startWith?: string }> = ({ asPage = false, startWith = '' }) => {
  const Heading = asPage ? 'h1' : 'h2';
  const [code, setCode] = useState(startWith);
  const [found, setFound] = useState<VerifiedCertificate | null>(null);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const card = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const look = async (wanted: string) => {
    if (!wanted.trim()) {
      setMessage('Type the code on the certificate first.');
      input.current?.focus();
      return;
    }
    setChecking(true);
    setMessage('Checking.');
    try {
      const result = await findCertificate(wanted);
      const real = result && !result.cancelled ? result : null;
      setFound(real);
      setMessage(result?.cancelled ? 'This certificate was cancelled. It doesn’t count as proof any more.' : result ? 'This one is real. See the details on the card.' : 'We don’t have a certificate with that code. Check it and try again.');
      if (real && window.innerWidth < 1060) card.current?.scrollIntoView?.({ block: 'center' });
    } catch (error) {
      console.error('Could not check the certificate', error);
      setMessage('We couldn’t check that just now. Try again in a moment.');
    } finally {
      setChecking(false);
    }
  };

  const check = (event: React.FormEvent) => {
    event.preventDefault();
    look(code);
  };

  // Someone scanned a certificate or followed its link: check it for them
  const started = useRef(false);
  useEffect(() => {
    if (!startWith || started.current) return;
    started.current = true;
    look(startWith);
  });

  const label = checking ? 'Checking' : found ? 'Verified' : 'Sample certificate';

  return (
    <section className="r-ce" id="certificate">
      <div className="r-in r-cg">
        <div className="r-tx">
          <Heading>Proof they can check.</Heading>
          <p className="r-lead">
            {asPage
              ? 'Type the code on the certificate. If the work was done on Ralvo, you’ll see who did it, for whom and when.'
              : 'Every certificate has its own code. An employer types it in and sees the work is real.'}
          </p>
          <form onSubmit={check} noValidate>
            <label htmlFor="certificate-code">Certificate code</label>
            <div className="r-fd">
              <input
                id="certificate-code"
                ref={input}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="SH-2941-XYZ"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
              />
              <button className="r-bt r-mt" disabled={checking}>
                Check it
              </button>
            </div>
            <p id="ck" role="status">
              {message}
            </p>
          </form>
        </div>
        <div className="r-mn">
          <img src={img('card')} alt="A young man in a red cap holding up his Ralvo certificate" loading="lazy" />
          <div className={`r-cert${checking ? ' r-wait' : ''}`} ref={card}>
            <div className="r-st">
              <Tick size={34} />
              <span>{label}</span>
            </div>
            <h3>{found?.name ?? 'Tobi Adeyemi'}</h3>
            <p>{found ? `${found.gig}, with ${found.org}` : 'Registered people at a health outreach.'}</p>
            <dl>
              <div>
                <dt>Issued</dt>
                <dd>{found?.date ?? '05/12/2026'}</dd>
              </div>
              {found?.hours && (
                <div>
                  <dt>Hours</dt>
                  <dd>{found.hours}</dd>
                </div>
              )}
              <div>
                <dt>Code</dt>
                <dd>{found?.code ?? 'SH-0000-XXX'}</dd>
              </div>
            </dl>
            {found?.how && <p className="r-how">{found.how}</p>}
          </div>
        </div>
      </div>
    </section>
  );
};
