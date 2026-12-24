import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { peekNext, takeNext } from '../../lib/returnTo';
import { supabase } from '../../lib/supabase';
import { AuthShell } from '../../redesign/AuthShell';
import { GoogleButton } from '../../redesign/GoogleButton';
import { Field, Problem, Send } from '../../redesign/fields';
import { doorOpen, focusFirstProblem } from '../../redesign/helpers';
import { checkEmail, checkPassword, plainError } from '../../redesign/validation';
import './Login.css'; // Shared: other pages still use some of these classes

const Login: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const gig = params.get('gig');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [next] = useState(peekNext);

  useEffect(() => {
    if (gig) localStorage.setItem('pendingGigApply', gig);
  }, [gig]);

  const problems = { email: checkEmail(email), password: checkPassword(password) };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSent(true);
    setProblem('');
    if (busy || focusFirstProblem(event.currentTarget, problems)) return;

    const address = email.trim();
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: address, password });
      if (error) throw error;

      const invite = localStorage.getItem('pending_team_invite_token');
      if (invite) {
        navigate(`/join-team?token=${invite}`);
        return;
      }

      const role = data.user?.user_metadata?.role;
      const back = gig ? null : takeNext(role || 'volunteer');
      if (back) {
        navigate(back, { replace: true });
        return;
      }
      if (role === 'organization') {
        navigate('/dashboard/org');
      } else if (role === 'admin') {
        navigate('/hq');
      } else {
        const pendingGig = localStorage.getItem('pendingGigApply');
        if (pendingGig) {
          localStorage.removeItem('pendingGigApply');
          navigate(`/dashboard/volunteer/gigs/${pendingGig}/apply`);
        } else {
          navigate('/dashboard/volunteer');
        }
      }
    } catch (error) {
      if (/email not confirmed/i.test((error as Error).message ?? '')) {
        // They joined but never typed the code: send a new one and take them there
        await supabase.auth.resend({ type: 'signup', email: address });
        navigate('/verify-contact', { state: { email: address } });
        return;
      }
      setProblem(plainError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      say="Good to see you again."
      person="flag"
      open={busy ? 1 : doorOpen(Object.values(problems).map((p) => !p))}
      back={{ to: '/', label: 'Back to home' }}
      aside={
        <>
          New here?{' '}
          <Link className="r-lk" to={gig ? `/signup?gig=${encodeURIComponent(gig)}` : '/signup'}>
            Join free
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <h1>Sign in</h1>
        <p className="r-sub">
          {next?.expired
            ? 'You were signed out. Sign in and we’ll take you back to where you were.'
            : next
              ? 'Sign in and we’ll take you to the page you wanted.'
              : 'Volunteers and organisations both sign in here.'}
        </p>
        <Problem>{problem}</Problem>
        <GoogleButton busy={busy} onBusy={setBusy} onProblem={(error) => setProblem(plainError(error))} />
        <Field
          id="email"
          type="email"
          label="Email address"
          placeholder="you@email.com"
          autoComplete="username"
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
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          check={checkPassword}
          sent={sent}
        />
        <Link className="r-lk" to="/forgot-password" style={{ margin: '-4px 0 8px' }}>
          Forgot your password?
        </Link>
        <Send busy={busy} busyLabel="Signing you in">
          Sign in
        </Send>
      </form>
    </AuthShell>
  );
};

export default Login;
