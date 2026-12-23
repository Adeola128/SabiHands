import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Closing, Doorway, Questions } from '../redesign/PageParts';
import { img } from '../redesign/helpers';
import { Arrow, Tick } from '../redesign/parts';
import '../redesign/pages.css';

const QUESTIONS = [
  ['Will I be paid?', 'Most gigs are unpaid. Some organisations cover transport or lunch, and the gig says so before you apply.'],
  ['What if I’ve never volunteered?', 'Start with an in-person gig near you, like registering people at an event. Those rarely ask for a CV.'],
  ['When do I get my certificate?', 'After the gig, the organisation confirms that you came. Your certificate then appears in your profile.'],
];

const ForVolunteers: React.FC = () => (
  <div className="rv r-pg">
    <Helmet>
      <title>For Volunteers &mdash; Build Your Track Record in Nigeria | Ralvo</title>
      <meta name="description" content="Find verified volunteer opportunities and NGO gigs across Nigeria. Complete gigs, get verified certificates, and build a track record employers can check." />
      <link rel="canonical" href="https://www.ralvo.com.ng/volunteers" />
    </Helmet>

    <section className="r-split r-mint">
      <div className="r-in">
        <div className="r-tx">
          <h1>
            Give a day.
            <br />
            Keep the proof.
          </h1>
          <p className="r-lead">Do real work with NGOs and companies across Nigeria, and leave with a certificate that anyone can check.</p>
          <div className="r-cta">
            <Link className="r-bt r-nv" to="/signup?role=volunteer">
              Join free
            </Link>
            <Link className="r-bt r-ln" to="/volunteer-opportunities/nigeria">
              See open gigs
            </Link>
          </div>
        </div>
        <Doorway photo="phone" alt="A smiling man pointing at gigs on the Ralvo app" className="r-wide" />
      </div>
    </section>

    <section className="r-sec">
      <div className="r-in">
        <h2>What you leave with</h2>
        <div className="r-bento">
          <div className="r-tile r-t1">
            <div>
              <h3>Proof of what you did</h3>
              <p>Each finished gig becomes a certificate with its own code. Put it on your CV or LinkedIn.</p>
            </div>
            <div className="r-mini">
              <span>
                <Tick size={30} /> Sample certificate
              </span>
              <b>Tobi Adeyemi</b>
              <small>Registered people at a health outreach</small>
              <small>Code SH-0000-XXX</small>
            </div>
          </div>
          <div className="r-tile r-t2">
            <img src={img('friends')} alt="Five friends laughing together in the street" loading="lazy" />
          </div>
          <div className="r-tile r-t3">
            <h3>People who know your work</h3>
            <p>You work beside the NGO’s own team, so someone has seen what you can do.</p>
          </div>
        </div>
      </div>
    </section>

    <section className="r-sec r-tint">
      <div className="r-in">
        <h2>Two ways to help</h2>
        <div className="r-two">
          <Link className="r-way" to="/volunteer-opportunities/nigeria">
            <img src={img('health')} alt="A health worker giving a young man an injection" loading="lazy" />
            <span>
              <b>In person</b>
              Outreaches, events, clean-ups and classes near you.
              <i>
                <Arrow />
              </i>
            </span>
          </Link>
          <Link className="r-way" to="/volunteer-opportunities/remote">
            <img src={img('laptop')} alt="Two young women working on a laptop" loading="lazy" />
            <span>
              <b>From home</b>
              Design, writing, social media and web work.
              <i>
                <Arrow />
              </i>
            </span>
          </Link>
        </div>
      </div>
    </section>

    <section className="r-sec">
      <div className="r-in r-qa">
        <div>
          <h2>Good to know</h2>
          <Link className="r-ul" to="/faq">
            All questions
          </Link>
        </div>
        <Questions items={QUESTIONS} openFirst />
      </div>
    </section>

    <Closing title="Start this weekend." text="Joining is free and takes a few minutes." to="/signup?role=volunteer" label="Join as a volunteer" />
  </div>
);

export default ForVolunteers;
