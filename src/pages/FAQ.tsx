import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Questions } from '../redesign/PageParts';
import '../redesign/pages.css';

const VOLUNTEERS = [
  ['Do I need a CV to apply for gigs?', 'You can join and build a profile without a CV. Some gigs do ask for one, and they say so before you apply.'],
  ['Are the gigs paid?', 'Most gigs are unpaid. They give you real experience, people who know your work, and proof of what you did. Some organisations cover transport or lunch, and the gig says so.'],
  ['How do I get my certificate?', 'When the gig is done, the organisation confirms that you came. Your certificate then appears in your profile, with a code that employers can check.'],
  ['Does Ralvo cost anything?', 'No. Ralvo is free for volunteers.'],
];

const ORGANISATIONS = [
  ['How much does it cost to post a gig?', 'You can post up to 2 gigs a month for free on the Community plan. Sabi Pro costs ₦15,000 a month, with unlimited gigs and automatic certificates.'],
  ['How do we get verified?', 'Register your organisation, then add your details and CAC documents. We check them before you can post.'],
  ['How do I know a volunteer is reliable?', 'Open their profile. You can see the gigs they have finished, their certificates and what other organisations said about them.'],
];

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
