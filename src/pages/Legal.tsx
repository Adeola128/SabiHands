import React from 'react';
import { Helmet } from 'react-helmet-async';
import '../redesign/pages.css';

interface LegalProps {
  type: 'terms' | 'privacy';
}

const UPDATED = 'August 1, 2026';

const TERMS_PARTS = [
  ['s1', 'Acceptance of Terms'],
  ['s2', 'Volunteer Obligations'],
  ['s3', 'Organization Obligations'],
];
const PRIVACY_PARTS = [
  ['s1', 'Information We Collect'],
  ['s2', 'How We Use Your Information'],
  ['s3', 'Public Certificates'],
];

const Terms = () => (
  <>
     <p>Welcome to Ralvo. These Terms of Service govern your use of the Ralvo platform, including both the volunteer application and the organization dashboard.</p>
    <h2 id="s1">1. Acceptance of Terms</h2>
    <p>By creating an account, whether as a Volunteer or an Organization, you agree to these terms. If you do not agree, do not use the platform.</p>
    <h2 id="s2">2. Volunteer Obligations</h2>
    <p>As a volunteer, you agree to:</p>
    <ul>
      <li>Provide accurate information on your profile.</li>
      <li>Only apply to gigs you fully intend to attend.</li>
      <li>Show up on time and conduct yourself professionally.</li>
    </ul>
    <h2 id="s3">3. Organization Obligations</h2>
    <p>As an organization, you agree to:</p>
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
      <li><strong>Organizations:</strong> Organization name, CAC number, contact details, and payment information.</li>
    </ul>
    <h2 id="s2">2. How We Use Your Information</h2>
    <p>We use the information to facilitate matches between volunteers and organizations, generate verifiable certificates, and communicate important updates.</p>
    <h2 id="s3">3. Public Certificates</h2>
    <p>Please note that any certificate you earn is meant to be public proof of your work. As such, the specific details on the certificate (your name, the organization, and the date) can be verified by anyone with the unique link.</p>
  </>
);

const Legal: React.FC<LegalProps> = ({ type }) => {
  const isTerms = type === 'terms';
  const title = isTerms ? 'Terms of Service' : 'Privacy Policy';

  return (
    <div className="rv r-pg">
      <Helmet>
        <title>{`${title} | Ralvo`}</title>
        <link rel="canonical" href={`https://www.ralvo.com.ng/${type}`} />
      </Helmet>
      <section className="r-top2">
        <div className="r-in">
          <h1>{title}</h1>
          <p className="r-lead">Last updated: {UPDATED}</p>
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
