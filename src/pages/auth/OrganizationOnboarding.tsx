import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { generateSlug } from '../../utils/slug';
import { AuthShell } from '../../redesign/AuthShell';
import { Choices, Field, Problem, Send } from '../../redesign/fields';
import { focusFirstProblem } from '../../redesign/helpers';
import { checkOrgName } from '../../redesign/validation';
import { plain } from '../../lib/plain';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { myOrganisation } from '../../lib/myOrg';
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

  // Never start over for an organisation that already told us these things
  const [saved, setSaved] = useState<{ slug?: string } | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let old = false;
    setFailed(false);
    void myOrganisation().then(({ data, error }) => {
      if (old) return;
      if (error) return setFailed(true);
      if (data?.location || data?.focus_area) {
        navigate('/dashboard/org', { replace: true });
        return;
      }
      if (data?.name) setName(data.name);
      if (data?.org_type) setType(data.org_type);
      if (data?.cac_number) setCac(data.cac_number);
      setSaved(data);
    });
    return () => { old = true; };
  }, [userId, tries, navigate]);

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
      const details = {
          user_id: user.id,
          name: name.trim() || 'Organisation',
          ...(!saved?.slug && { slug: await freeSlug(user.id) }),
          // Only sent when answered, so nothing already saved is wiped
          ...(location.trim() && { location: location.trim() }),
          ...(focus && { focus_area: focus }),
          ...(type && { org_type: type }),
          ...(cac.trim() && { cac_number: cac.trim() }),
        };
      // Changed if it's there, added if it isn't. "Add or change" in one step isn't allowed for the private details.
      const change = () => supabase.from('organizations').update(details).eq('user_id', user.id).select('id');
      const { data: changed, error: failed } = await change();
      let error = failed;
      if (!error && !changed?.length) {
        ({ error } = await supabase.from('organizations').insert(details));
        if (error?.code === '23505' && !/slug/.test(error.message)) ({ error } = await change()); // already added by the first tap
      }
      if (error) throw error;
      await supabase.auth.updateUser({ data: { onboarding_complete: true } });
      navigate('/dashboard/org', { replace: true });
    } catch (error) {
      console.error('Could not save the organisation', error);
      setProblem(`We couldn’t save that. ${plain(error)}`);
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

  if (failed) return <Stuck whole trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (user && saved === undefined) return <LoadingScreen cover message="Opening Ralvo" />;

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
