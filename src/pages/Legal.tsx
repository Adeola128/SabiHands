import React from 'react';
import { Helmet } from 'react-helmet-async';
import '../redesign/pages.css';

interface LegalProps {
  type: 'terms' | 'privacy';
}

const UPDATED = { terms: 'August 1, 2026', privacy: 'December 25, 2026' };

const TERMS_PARTS = [
  ['s1', 'Acceptance of Terms'],
  ['s2', 'Volunteer Obligations'],
  ['s3', 'Organisation Obligations'],
];
const PRIVACY_PARTS = [
  ['s1', 'Information We Collect'],
  ['s2', 'How We Use Your Information'],
  ['s3', 'Public Certificates'],
  ['s4', 'Your Public Page'],
];

const Terms = () => (
  <>
     <p>Welcome to Ralvo. These Terms of Service govern your use of the Ralvo platform, including both the volunteer application and the organisation dashboard.</p>
    <h2 id="s1">1. Acceptance of Terms</h2>
    <p>By creating an account, whether as a Volunteer or an Organisation, you agree to these terms. If you do not agree, do not use the platform.</p>
    <h2 id="s2">2. Volunteer Obligations</h2>
    <p>As a volunteer, you agree to:</p>
    <ul>
      <li>Provide accurate information on your profile.</li>
      <li>Only apply to gigs you fully intend to attend.</li>
      <li>Show up on time and conduct yourself professionally.</li>
    </ul>
    <h2 id="s3">3. Organisation Obligations</h2>
    <p>As an organisation, you agree to:</p>
    <ul>
      <li>Accurately describe the scope and location of your gigs.</li>
      <li>Provide a safe working environment for volunteers.</li>
      <li>Promptly confirm attendance so certificates can be issued.</li>
    </ul>
  </>
);

const Privacy = () => (
  <>
     <p>Your privacy is important to us. This Privacy Policy explains how Ralvo collects, uses, and shares your personal information.</p>
    <h2 id="s1">1. Information We Collect</h2>
    <p>We collect information you provide directly to us when you create an account, apply for a gig, or issue a certificate.</p>
    <ul>
      <li><strong>Volunteers:</strong> Name, email, skills, and gig history.</li>
      <li><strong>Organisations:</strong> Organisation name, CAC number and contact details. A group without a CAC number gives us its leader’s name and phone number, and a letter from someone who knows it. Only the Ralvo team sees those. We never show an organisation’s contact email, phone or CAC number to other people.</li>
      <li><strong>Your CV, if you add one:</strong> Only you, the organisations you apply to with it, and the Ralvo team can open it.</li>
      <li><strong>When you ask for help:</strong> What you write, any picture you add, the page and gig it is about, what went wrong, and the type of phone or computer you use. Only the Ralvo team can read it.</li>
    </ul>
    <h2 id="s2">2. How We Use Your Information</h2>
    <p>We use the information to facilitate matches between volunteers and organisations, generate verifiable certificates, and communicate important updates.</p>
    <h2 id="s3">3. Public Certificates</h2>
    <p>Please note that any certificate you earn is meant to be public proof of your work. As such, the specific details on the certificate (your name, the organisation, and the date) can be verified by anyone with the unique link.</p>
    <h2 id="s4">4. Your Public Page</h2>
    <p>A volunteer’s page is private until they choose to open it. We ask once, and nobody’s page opens unless they say yes. You must be 18 or older to open yours.</p>
    <p>When your page is open, anyone can see your name, state and headline, and the parts you choose to show: your photo, confirmed work, what organisations said, what you wrote about yourself, your skills, causes, education and free days. Search engines such as Google may list it. We never show your phone number, email address or CV on it.</p>
    <p>You can close your page or hide any part at any time, under “Who can see me”. It closes at once on Ralvo. Search engines can take a few weeks to remove what they saved.</p>
  </>
);

const Legal: React.FC<LegalProps> = ({ type }) => {
  const isTerms = type === 'terms';
  const title = isTerms ? 'Terms of Service' : 'Privacy Policy';

  return (
    <div className="rv r-pg">
      <Helmet>
        <title>{`${title} | Ralvo`}</title>
        <meta name="description" content={isTerms ? "The rules for using Ralvo, for volunteers and organisations in Nigeria." : "What Ralvo keeps about you, who can see it, and how to change or delete it."} />
        <link rel="canonical" href={`https://www.ralvo.com.ng/${type}`} />
      </Helmet>
      <section className="r-top2">
        <div className="r-in">
          <h1>{title}</h1>
          <p className="r-lead">Last updated: {UPDATED[type]}</p>
        </div>
      </section>
      <section className="r-sec">
        <div className="r-in r-doc">
          <nav aria-label="On this page">
            {(isTerms ? TERMS_PARTS : PRIVACY_PARTS).map(([id, label]) => (
              <a key={id} href={`#${id}`}>
                {label}
              </a>
            ))}
          </nav>
          <div className="r-prose">{isTerms ? <Terms /> : <Privacy />}</div>
        </div>
      </section>
    </div>
  );
};

export default Legal;
