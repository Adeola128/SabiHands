import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { AuthShell, Door } from '../../redesign/AuthShell';
import { GoogleButton } from '../../redesign/GoogleButton';
import { Field, Problem, Send } from '../../redesign/fields';
import { doorOpen, focusFirstProblem } from '../../redesign/helpers';
import { Logo } from '../../redesign/parts';
import { checkEmail, checkName, checkNewPassword, checkOrgName, plainError } from '../../redesign/validation';
import './Signup.css'; // Shared: other pages still use some of these classes

type Role = 'volunteer' | 'org';

const COPY = {
  volunteer: {
    say: 'Your first gig is behind this door.',
    title: 'Join as a volunteer',
    sub: 'Free, and no CV needed to join.',
    name: 'Full name',
    nameExample: 'Ade Okonkwo',
    email: 'Email address',
    emailExample: 'you@email.com',
  },
  org: {
    say: 'Good people are behind this door.',
    title: 'Find volunteers',
    sub: 'Set up your organisation and get verified, then post a gig.',
    name: 'Organisation name',
    nameExample: 'Lagos Environmental Trust',
    email: 'Work email address',
    emailExample: 'you@organisation.org',
  },
};

/** Keeps the rest of the address, such as ?gig=, when moving between screens. */
const withRole = (params: URLSearchParams, role?: Role) => {
  const next = new URLSearchParams(params);
  if (role) next.set('role', role);
  else next.delete('role');
  const query = next.toString();
  return `/signup${query ? `?${query}` : ''}`;
};

const ChooseDoor: React.FC<{ params: URLSearchParams; loginLink: string }> = ({ params, loginLink }) => (
  <div className="ac">
    <main className="r-v r-ch r-on">
      <div className="r-top">
        <Link to="/">
          <Logo />
        </Link>
        <h1 className="r-hide">Join Ralvo</h1>
        <span>
          <span className="r-q">Have an account?</span>{' '}
          <Link className="r-lk" to={loginLink}>
            Sign in
          </Link>
        </span>
      </div>
      <Link className="r-half r-vo" to={withRole(params, 'volunteer')}>
        <p className="r-say">I want to volunteer</p>
        <p>Find a gig, do good work, get proof.</p>
        <span className="r-b r-pr">Join as a volunteer</span>
        <Door person="pair" />
      </Link>
      <Link className="r-half r-or" to={withRole(params, 'org')}>
        <p className="r-say">I need volunteers</p>
        <p>For NGOs, schools and companies.</p>
        <span className="r-b">Join as an organisation</span>
        <Door person="ngo" />
      </Link>
    </main>
  </div>
);

const SignupForm: React.FC<{ role: Role; params: URLSearchParams; loginLink: string }> = ({ role, params, loginLink }) => {
  const navigate = useNavigate();
  const isOrg = role === 'org';
  const copy = COPY[role];
  const checkFullName = isOrg ? checkOrgName : checkName;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [news, setNews] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<React.ReactNode>(null);

  const problems = {
    fullName: checkFullName(fullName),
    email: checkEmail(email),
    password: checkNewPassword(password),
    agree: agreed ? '' : 'Tick this box to continue.',
  };

  // Someone who signed up but never typed the code gets a new one in the usual way. This is for finished accounts,
  // where no code would ever arrive.
  const newCode = async (address: string) => {
    const { error } = await supabase.auth.resend({ type: 'signup', email: address });
    if (error) setProblem(plainError(error));
    else navigate('/verify-contact', { state: { email: address, role } });
  };
  const alreadyRegistered = (address: string) => {
    setProblem(
      <>
        You already have an account with this email. <Link to={loginLink}>Sign in</Link> or <Link to="/forgot-password">reset your password</Link>. Never typed your code?{' '}
        <button type="button" className="r-lk" onClick={() => void newCode(address)}>Get a new one</button>.
      </>,
    );
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSent(true);
    setProblem(null);
    if (busy || focusFirstProblem(event.currentTarget, problems)) return;

    const address = email.trim();
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: { data: { role: isOrg ? 'organization' : 'volunteer', full_name: fullName.trim(), news } },
      });
      if (error) throw error;
      // Supabase can hide that an email is taken: it answers with a user that has no identities
      if (data?.user?.identities?.length === 0) alreadyRegistered(address);
      else navigate('/verify-contact', { state: { email: address, role } });
    } catch (error) {
      console.error('Sign-up failed', error);
      if ((error as Error).message === 'User already registered') alreadyRegistered(address);
      else setProblem(plainError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      say={copy.say}
      person={isOrg ? 'ngo' : 'pair'}
      navy={isOrg}
      open={busy ? 1 : doorOpen(Object.values(problems).map((p) => !p))}
      back={{ to: withRole(params), label: 'Back' }}
      aside={
        <>
          Have an account?{' '}
          <Link className="r-lk" to={loginLink}>
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <h1>{copy.title}</h1>
        <p className="r-sub">{copy.sub}</p>
        <Problem>{problem}</Problem>
        <GoogleButton
          role={isOrg ? 'organization' : 'volunteer'}
          busy={busy}
          onBusy={setBusy}
          onProblem={(error) => setProblem(plainError(error))}
        />
        <Field
          id="fullName"
          label={copy.name}
          placeholder={copy.nameExample}
          autoComplete={isOrg ? 'organization' : 'name'}
          autoCapitalize="words"
          value={fullName}
          onChange={setFullName}
          check={checkFullName}
          sent={sent}
        />
        <Field
          id="email"
          type="email"
          label={copy.email}
          placeholder={copy.emailExample}
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={setEmail}
          check={checkEmail}
          sent={sent}
        />
        <Field
          id="password"
          type="password"
          label="Password"
          hint="8 characters or more"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          check={checkNewPassword}
          sent={sent}
        />
        <label className={`r-ag${sent && !agreed ? ' r-bad' : ''}`}>
          <input
            id="agree"
            type="checkbox"
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
            aria-invalid={sent && !agreed}
            aria-describedby={sent && !agreed ? 'agree-problem' : undefined}
          />
          <span>
            I agree to the <Link to="/terms">Terms of Service</Link> and <Link to="/privacy">Privacy Policy</Link>
          </span>
          {sent && !agreed && (
            <p className="r-er" id="agree-problem">
              {problems.agree}
            </p>
          )}
        </label>
        <label className="r-ag">
          <input type="checkbox" checked={news} onChange={(event) => setNews(event.target.checked)} />
          <span>Email me Ralvo news, about once a month. I can stop it any time.</span>
        </label>
        <Send busy={busy} busyLabel="Creating your account">
          Create account
        </Send>
      </form>
    </AuthShell>
  );
};

const Signup: React.FC = () => {
  const [params] = useSearchParams();
  const role = params.get('role');
  const gig = params.get('gig');

  // Remembered so they land on this gig's application once they have joined
  useEffect(() => {
    if (gig) localStorage.setItem('pendingGigApply', gig);
  }, [gig]);

  const loginLink = gig ? `/login?gig=${encodeURIComponent(gig)}` : '/login';

  if (role !== 'volunteer' && role !== 'org') return <ChooseDoor params={params} loginLink={loginLink} />;
  return <SignupForm key={role} role={role} params={params} loginLink={loginLink} />;
};

export default Signup;
