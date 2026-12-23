import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Questions } from '../redesign/PageParts';
import { Tick } from '../redesign/parts';
import '../redesign/pages.css';

const PLANS = [
  {
    name: 'Community',
    price: '₦0',
    note: 'For small teams and first gigs.',
    features: ['Up to 2 gigs a month', 'Up to 10 volunteers on each gig', 'You issue the certificates yourself', 'A basic organisation profile'],
    label: 'Start free',
  },
  {
    name: 'Sabi Pro',
    price: '₦15,000',
    note: 'For organisations that need people often.',
    features: [
      'As many gigs as you need',
      'As many volunteers as you need',
      'Certificates issued automatically',
      'A Pro badge on your profile',
      'Your gigs shown first to volunteers',
      'Impact reports to download for your board',
    ],
    label: 'Start with Pro',
  },
];

const QUESTIONS = [
  ['Do volunteers pay?', 'No. Ralvo is free for volunteers. Only organisations pay, and only on the Pro plan.'],
  ['Do we have to be verified on the free plan?', 'Yes. We check every organisation, whichever plan it is on.'],
];

const Membership: React.FC = () => (
  <div className="rv r-pg">
    <Helmet>
      <title>Prices for Organisations | Ralvo</title>
      <meta name="description" content="Post up to 2 volunteer gigs a month for free, or go unlimited with Sabi Pro for ₦15,000 a month. Volunteers never pay." />
      <link rel="canonical" href="https://www.ralvo.com.ng/membership" />
    </Helmet>

    <section className="r-price">
      <div className="r-in">
        <h1>
          Start free.
          <br />
          Pay when you grow.
        </h1>
        <p className="r-lead">These prices are for organisations. Volunteers never pay.</p>
        <div className="r-plans">
          {PLANS.map((plan, i) => (
            <div key={plan.name} className={`r-plan${i ? ' r-pro' : ''}`}>
              <h2>{plan.name}</h2>
              <p>{plan.note}</p>
              <p className="r-cost">
                {plan.price} <small>a month</small>
              </p>
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Tick size={26} />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link className={`r-bt ${i ? 'r-mt' : 'r-nv'}`} to="/signup?role=org">
                {plan.label}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>

    <section className="r-sec">
      <div className="r-in r-qa">
        <div>
          <h2>Before you choose</h2>
          <Link className="r-ul" to="/contact">
            Ask us something else
          </Link>
        </div>
        <Questions items={QUESTIONS} openFirst />
      </div>
    </section>
  </div>
);

export default Membership;
