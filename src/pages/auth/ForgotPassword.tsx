import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { AuthShell } from '../../redesign/AuthShell';
import { Field, Problem, Send } from '../../redesign/fields';
import { doorOpen, focusFirstProblem } from '../../redesign/helpers';
import { checkEmail, plainError } from '../../redesign/validation';

const WAIT_SECONDS = 60;

const ForgotPassword: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = async () => {
    setProblem('');
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setDone(true);
      setWait(WAIT_SECONDS);
    } catch (error) {
      setProblem(plainError(error));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSent(true);
    if (busy || focusFirstProblem(event.currentTarget, { email: checkEmail(email) })) return;
    void send();
  };

  if (done) {
    return (
      <AuthShell say="Your key is on the way." person="phone" open={0.46} back={{ to: '/login', label: 'Back to sign in' }}>
        <h1>Check your email</h1>
        <p className="r-sub">
          If <b>{email.trim()}</b> has a Ralvo account, a link is on its way. It can take a few minutes. Look in spam too.
        </p>
        <Problem>{problem}</Problem>
        <button type="button" className="r-b r-gg2" onClick={send} disabled={busy || wait > 0}>
          {wait > 0 ? `Send again in ${wait}s` : 'Send it again'}
        </button>
        <p className="r-cen">
          <button
            type="button"
            className="r-lk r-plain"
            onClick={() => {
              setDone(false);
              setSent(false);
            }}
          >
            Use a different email
          </button>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      say="Locked out? Happens to everyone."
      person="phone"
      open={busy ? 1 : doorOpen([!checkEmail(email), false])}
      back={{ to: '/login', label: 'Back to sign in' }}
    >
      <form onSubmit={submit} noValidate>
        <h1>Reset your password</h1>
        <p className="r-sub">Type your email and we’ll send you a link to set a new one.</p>
        <Problem>{problem}</Problem>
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
        <Send busy={busy} busyLabel="Sending">
          Send the link
        </Send>
        <p className="r-nt2">
          Joined with Google? <Link to="/login">Sign in with Google</Link> instead.
        </p>
      </form>
    </AuthShell>
  );
};

export default ForgotPassword;
