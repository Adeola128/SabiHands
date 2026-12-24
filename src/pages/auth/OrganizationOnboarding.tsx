import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { generateSlug } from '../../utils/slug';
import { AuthShell } from '../../redesign/AuthShell';
import { Choices, Field, Problem, Send } from '../../redesign/fields';
import { focusFirstProblem } from '../../redesign/helpers';
import { checkOrgName, plainError } from '../../redesign/validation';
import './Signup.css'; // Shared: other pages still use some of these classes

// `value` is what is saved. Only change `label`.
const TYPES = [
  { value: 'NGO', label: 'NGO' },
  { value: 'Company', label: 'Company' },
  { value: 'Government', label: 'Government agency' },
  { value: 'Education', label: 'School or university' },
];
const FOCUS = [
  { value: 'Finding skilled volunteers', label: 'Finding skilled volunteers' },
  { value: 'Tracking volunteer impact hours', label: 'Tracking volunteer hours' },
  { value: 'Managing event registrations', label: 'Managing event sign-ups' },
  { value: 'Building a community', label: 'Building a community' },
];
const STEPS = 3;

const OrganizationOnboarding: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const known = user?.user_metadata;

  const [step, setStep] = useState(1);
  const [name, setName] = useState<string>(known?.full_name || '');
  const [location, setLocation] = useState('');
  const [type, setType] = useState<string>(known?.org_type || '');
  const [cac, setCac] = useState<string>(known?.cac_number || '');
  const [focus, setFocus] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // After a refresh the account arrives a moment later: fill in what they told us at sign-up
  useEffect(() => {
    if (!known) return;
    setName((was) => was || known.full_name || '');
    setType((was) => was || known.org_type || '');
    setCac((was) => was || known.cac_number || '');
  }, [known]);

  const freeSlug = async (userId: string) => {
    const base = generateSlug(name || 'Organisation');
    for (let n = 0; ; n++) {
      const slug = n ? `${base}-${n}` : base;
      const { data } = await supabase.from('organizations').select('user_id').eq('slug', slug).maybeSingle();
      if (!data || data.user_id === userId) return slug;
    }
  };

  const finish = async () => {
    if (!user) {
      setProblem('You’re signed out. Sign in again to finish.');
      return;
    }
    setProblem('');
    setBusy(true);
    try {
      const { error } = await supabase.from('organizations').upsert(
        {
          user_id: user.id,
          name: name.trim() || 'Organisation',
          slug: await freeSlug(user.id),
          location: location.trim(),
          focus_area: focus || null,
          // Only sent when answered, so nothing already saved is wiped
          ...(type && { org_type: type }),
          ...(cac.trim() && { cac_number: cac.trim() }),
        },
        { onConflict: 'user_id' },
      );
      if (error) throw error;
      await supabase.auth.updateUser({ data: { onboarding_complete: true } });
      navigate('/dashboard/org', { replace: true });
    } catch (error) {
      console.error('Could not save the organisation', error);
      setProblem(`We couldn’t save that. ${plainError(error)}`);
      setBusy(false);
    }
  };

  const next = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (step === 1) {
      setSent(true);
      if (focusFirstProblem(event.currentTarget, { name: checkOrgName(name) })) return;
    }
    if (step < STEPS) setStep(step + 1);
    else void finish();
  };

  return (
    <AuthShell say="You’re in." person="ngo" navy welcome>
      <form onSubmit={next} key={step} noValidate>
        <p className="r-count">
          Step {step} of {STEPS}
        </p>
        {step === 1 && (
          <>
            <h1>Your organisation</h1>
            <p className="r-sub">Volunteers will see this on your gigs.</p>
            <Field
              id="name"
              label="Organisation name"
              autoComplete="organization"
              value={name}
              onChange={setName}
              check={checkOrgName}
              sent={sent}
            />
            <Field
              id="location"
              label="City or town"
              placeholder="Ibadan"
              autoComplete="address-level2"
              value={location}
              onChange={setLocation}
            />
          </>
        )}
        {step === 2 && (
          <>
            <h1>Tell us who you are</h1>
            <p className="r-sub">We check every organisation before it can post a gig.</p>
            <Choices label="Organisation type" options={TYPES} chosen={[type]} onToggle={(v) => setType(v === type ? '' : v)} />
            <Field id="cac" label="CAC registration number" hint="You can add this later" placeholder="RC1234567" value={cac} onChange={setCac} />
          </>
        )}
        {step === 3 && (
          <>
            <h1>What do you need most?</h1>
            <p className="r-sub">Pick one. We’ll set up your dashboard around it.</p>
            <Problem>{problem}</Problem>
            <Choices label="Main need" options={FOCUS} chosen={[focus]} onToggle={(v) => setFocus(v === focus ? '' : v)} />
          </>
        )}
        <Send busy={busy} busyLabel="Setting up">
          {step === STEPS ? 'Go to my dashboard' : 'Next'}
        </Send>
        {step > 1 && (
          <p className="r-cen">
            <button type="button" className="r-lk r-plain" onClick={() => setStep(step - 1)} disabled={busy}>
              Back
            </button>
          </p>
        )}
      </form>
    </AuthShell>
  );
};

export default OrganizationOnboarding;
