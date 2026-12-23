import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { AuthShell } from '../../redesign/AuthShell';
import { Field, Problem, Send } from '../../redesign/fields';
import { doorOpen, focusFirstProblem } from '../../redesign/helpers';
import { checkCode, checkEmail, cleanCode, plainError } from '../../redesign/validation';

const VerifyContact: React.FC = () => {
  const navigate = useNavigate();
  const state = useLocation().state as { email?: string; role?: string } | null;
  const known = state?.email ?? '';

  const [email, setEmail] = useState(known);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');

  const problems = { email: known ? '' : checkEmail(email), code: checkCode(code) };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSent(true);
    setProblem('');
    setNote('');
    if (busy || focusFirstProblem(event.currentTarget, problems)) return;

    setBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token: cleanCode(code), type: 'signup' });
      if (error) throw error;
      // The account itself knows the role, even if this page was refreshed
      const role = data?.user?.user_metadata?.role ?? state?.role;
      navigate(role === 'org' || role === 'organization' ? '/onboarding/organization' : '/onboarding/volunteer');
    } catch (error) {
      setProblem(plainError(error));
      setBusy(false);
    }
  };

  const resend = async () => {
    setProblem('');
    setNote('');
    const wrong = checkEmail(email);
    if (wrong) {
      setProblem(wrong);
      return;
    }
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
    if (error) setProblem(plainError(error));
    else setNote('New code sent. Use the latest one.');
  };

  return (
    <AuthShell
      say="Nearly there."
      person="pair"
      open={busy ? 1 : doorOpen([true, !checkCode(code)])}
      back={{ to: '/signup', label: 'Start again' }}
    >
      <form onSubmit={submit} noValidate>
        <h1>Check your email</h1>
        <p className="r-sub">
          We sent a 6-digit code to <b>{known || 'your email'}</b>. Type it here to finish joining.
        </p>
        <Problem>{problem}</Problem>
        {!known && (
          <Field
            id="email"
            type="email"
            label="Email address"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={setEmail}
            check={checkEmail}
            sent={sent}
          />
        )}
        <Field
          id="code"
          label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          placeholder="000000"
          style={{ fontSize: 26, letterSpacing: '.32em', fontWeight: 800 }}
          value={code}
          onChange={setCode}
          check={checkCode}
          sent={sent}
        />
        <Send busy={busy} busyLabel="Checking">
          Finish joining
        </Send>
        <p className="r-cen">
          <button type="button" className="r-lk r-plain" onClick={resend}>
            Send a new code
          </button>
        </p>
        <p className="r-nt2" role="status">
          {note || 'It can take a minute. Look in your spam folder too.'}
        </p>
      </form>
    </AuthShell>
  );
};

export default VerifyContact;
