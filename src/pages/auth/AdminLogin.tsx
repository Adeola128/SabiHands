import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { peekNext, takeNext } from '../../lib/returnTo';
import { supabase } from '../../lib/supabase';
import { AuthShell } from '../../redesign/AuthShell';
import { GoogleButton } from '../../redesign/GoogleButton';
import { Field, Problem, Send } from '../../redesign/fields';
import { doorOpen, focusFirstProblem } from '../../redesign/helpers';
import { checkEmail, checkPassword, plainError } from '../../redesign/validation';

/** The way into HQ. HQ itself asks the database whether the account is an admin. */
const AdminLogin: React.FC = () => {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [next] = useState(() => peekNext()?.path ?? '/hq');
  const problems = { email: checkEmail(email), password: checkPassword(password) };

  if (!loading && user && !busy) return <Navigate to={next.startsWith('/hq') ? next : '/hq'} replace />;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSent(true);
    setProblem('');
    if (busy || focusFirstProblem(event.currentTarget, problems)) return;
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setProblem(plainError(error));
      setBusy(false);
    } else navigate(takeNext('admin') ?? '/hq');
  };

  return (
    <AuthShell say="Ralvo HQ." person="flag" open={busy ? 1 : doorOpen(Object.values(problems).map((one) => !one))} back={{ to: '/', label: 'Back to home' }}>
      <form onSubmit={submit} noValidate>
        <h1>Sign in to HQ</h1>
        <p className="r-sub">Only for Ralvo admins.</p>
        <Problem>{problem}</Problem>
        <GoogleButton to="/hq" busy={busy} onBusy={setBusy} onProblem={(error) => setProblem(plainError(error))} />
        <Field id="email" type="email" label="Email address" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={setEmail} check={checkEmail} sent={sent} />
        <Field id="password" type="password" label="Password" autoComplete="current-password" value={password} onChange={setPassword} check={checkPassword} sent={sent} />
        <Link className="r-lk" to="/forgot-password" style={{ margin: '-4px 0 8px' }}>Forgot your password?</Link>
        <Send busy={busy} busyLabel="Signing you in">Sign in</Send>
      </form>
    </AuthShell>
  );
};

export default AdminLogin;
