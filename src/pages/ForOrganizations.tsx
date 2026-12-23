import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Closing, Doorway } from '../redesign/PageParts';
import { Tick } from '../redesign/parts';
import '../redesign/pages.css';

const STEPS = [
  ['Get verified', 'Tell us who you are and add your CAC number. We check every organisation.'],
  ['Post the gig', 'Say what you need, where, when and for how long.'],
  ['Choose your team', 'See who applied, their skills and the gigs they have finished.'],
  ['Confirm who came', 'Mark attendance. Your volunteers get certificates with your name on them.'],
];

const ForOrganizations: React.FC = () => (
  <div className="rv r-pg">
    <Helmet>
      <title>For NGOs &amp; Companies &mdash; Find Verified Volunteers in Nigeria | Ralvo</title>
      <meta name="description" content="Post a gig, choose from the volunteers who apply, and give them certificates that employers can check. For NGOs, schools and companies in Nigeria." />
      <link rel="canonical" href="https://www.ralvo.com.ng/organizations" />
    </Helmet>

    <section className="r-split r-navy">
      <div className="r-in">
        <div className="r-tx">
          <h1>Your cause needs hands.</h1>
          <p className="r-lead">Post a gig, choose from people who want to be there, and thank them with a certificate that counts.</p>
          <div className="r-cta">
            <Link className="r-bt r-mt" to="/signup?role=org">
              Post a gig
            </Link>
            <Link className="r-bt r-ln" to="/membership">
              See prices
            </Link>
          </div>
        </div>
        <Doorway photo="ngo" alt="A confident woman in an orange patterned dress, arms folded" className="r-tall" />
      </div>
    </section>

    <section className="r-sec r-tint">
      <div className="r-in r-chat">
        <div>
          <h2>Leave the group chat.</h2>
          <p className="r-lead">You know how it goes. Forty people say yes, nine come, and nobody has a list.</p>
        </div>
        <div className="r-vs" aria-hidden="true">
          <div className="r-bub">
            <p>Who is coming on Saturday?</p>
            <p>Me</p>
            <p>I’ll try</p>
            <p>Please where is the venue again</p>
          </div>
          <div className="r-list">
            <b>Saturday’s team</b>
            {['Amaka O.', 'Yusuf B.', 'Dami A.'].map((name) => (
              <span key={name}>
                {name}
                <Tick size={28} />
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>

    <section className="r-sec">
      <div className="r-in r-qa">
        <h2>From sign-up to thank you</h2>
        <ol className="r-ol">
          {STEPS.map(([title, text]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>

    <Closing tone="mint" title="Two gigs a month, free." text="Start on the Community plan. Move to Pro when you need more." to="/signup?role=org" label="Register your organisation" />
  </div>
);

export default ForOrganizations;
