import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { ORGANISATIONS, VOLUNTEERS } from '../lib/answers';
import { Questions } from '../redesign/PageParts';
import '../redesign/pages.css';

const searchData = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [...VOLUNTEERS, ...ORGANISATIONS].map(([name, text]) => ({
    '@type': 'Question',
    name,
    acceptedAnswer: { '@type': 'Answer', text },
  })),
});

const FAQ: React.FC = () => (
  <div className="rv r-pg">
    <Helmet>
      <title>Frequently Asked Questions | Ralvo</title>
      <meta name="description" content="Got questions about volunteering in Nigeria or posting gigs on Ralvo? Read our FAQs on verification, certificates, and more." />
      <link rel="canonical" href="https://www.ralvo.com.ng/faq" />
      <script type="application/ld+json">{searchData}</script>
    </Helmet>

    <section className="r-top2">
      <div className="r-in">
        <h1>Ask away.</h1>
        <p className="r-lead">
          Can’t find it here?{' '}
          <Link className="r-ul" to="/contact">
            Write to us
          </Link>
        </p>
      </div>
    </section>

    <section className="r-sec r-tint">
      <div className="r-in r-qa">
        <h2>For volunteers</h2>
        <Questions items={VOLUNTEERS} openFirst />
      </div>
      <div className="r-in r-qa r-next">
        <h2>For organisations</h2>
        <Questions items={ORGANISATIONS} />
      </div>
    </section>
  </div>
);

export default FAQ;
