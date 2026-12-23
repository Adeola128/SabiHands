import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { AuthShell } from '../../redesign/AuthShell';
import { Field, Problem, Send } from '../../redesign/fields';
import { doorOpen, focusFirstProblem } from '../../redesign/helpers';
import { checkNewPassword, plainError } from '../../redesign/validation';

type LinkState = 'checking' | 'good' | 'bad';

// How long to give Supabase to read the link in the address before calling it expired
const LINK_WAIT_MS = 4000;

const ResetPassword: React.FC = () => {
  const navigate = useNavigate();
  const [link, setLink] = useState<LinkState>('checking');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // The email link signs the person in for this one job. Without that there is nothing to change.
  useEffect(() => {
    if (/error(_code)?=/.test(window.location.hash + window.location.search)) {
      setLink('bad');
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setLink('good');
    });
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setLink('good');
    });
    const timer = setTimeout(() => setLink((was) => (was === 'checking' ? 'bad' : was)), LINK_WAIT_MS);
    return () => {
      clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSent(true);
    setProblem('');
    if (busy || focusFirstProblem(event.currentTarget, { password: checkNewPassword(password) })) return;

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success('Your new password is saved.');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setProblem(plainError(error));
      setBusy(false);
    }
  };

  if (link !== 'good') {
    return (
      <AuthShell say="A fresh key." person="phone" back={{ to: '/login', label: 'Back to sign in' }}>
        {link === 'checking' ? (
          <p className="r-sub" role="status">
            Checking your link.
          </p>
        ) : (
          <>
            <h1>This link has expired</h1>
            <p className="r-sub">Reset links only work once, and only for a short time. Get a new one and open it from the latest email.</p>
            <Link className="r-b r-pr" to="/forgot-password">
              Send me a new link
            </Link>
          </>
        )}
      </AuthShell>
    );
  }

  return (
    <AuthShell
      say="A fresh key."
      person="phone"
      open={busy ? 1 : doorOpen([!checkNewPassword(password), false])}
      back={{ to: '/login', label: 'Back to sign in' }}
    >
      <form onSubmit={submit} noValidate>
        <h1>Set a new password</h1>
        <p className="r-sub">You’ll use it the next time you sign in.</p>
        <Problem>{problem}</Problem>
        <Field
          id="password"
          type="password"
          label="New password"
          hint="8 characters or more"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          check={checkNewPassword}
          sent={sent}
        />
        <Send busy={busy} busyLabel="Saving">
          Save and continue
        </Send>
      </form>
    </AuthShell>
  );
};

export default ResetPassword;
