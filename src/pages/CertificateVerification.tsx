import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useParams, useSearchParams } from 'react-router-dom';
import { CertificateCheck } from '../redesign/CertificateCheck';
import { Closing } from '../redesign/PageParts';
import '../redesign/pages.css';

const FACTS = [
  ['Who', 'The volunteer’s name, as it is on Ralvo.'],
  ['What', 'The gig they finished, and the organisation that ran it.'],
  ['When', 'The date the certificate was issued.'],
  ['How we know', 'Whether they checked in or sent work on Ralvo, and who confirmed it.'],
];

const CertificateVerification: React.FC = () => {
  const { code } = useParams();
  const [search] = useSearchParams();
  const startWith = code ?? search.get('code') ?? '';

  return (
  <div className="rv r-pg">
    <Helmet>
      <title>Check a Certificate | Ralvo</title>
      <meta name="description" content="Check that a Ralvo volunteer certificate is real. Type its code to see who did the work, for which organisation and when." />
      <link rel="canonical" href="https://www.ralvo.com.ng/verify" />
    </Helmet>

    <CertificateCheck key={startWith} asPage startWith={startWith} />

    <section className="r-sec">
      <div className="r-in">
        <h2>What you’ll see</h2>
        <dl className="r-facts">
          {FACTS.map(([term, text]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <p className="r-aside">If a code isn’t found, check for a typing mistake first. If it still isn’t found, we didn’t issue it.</p>
      </div>
    </section>

    <Closing tone="mint" title="Need people like this?" text="Post a gig and choose from the volunteers who apply." to="/organizations" label="See how it works" />
  </div>
  );
};

export default CertificateVerification;
