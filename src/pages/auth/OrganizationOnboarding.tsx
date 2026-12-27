import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { generateSlug } from '../../utils/slug';
import { AuthShell } from '../../redesign/AuthShell';
import { Field, Problem, Send } from '../../redesign/fields';
import { focusFirstProblem } from '../../redesign/helpers';
import { checkOrgName } from '../../redesign/validation';
import { checkCac } from '../../lib/cac';
import { plain } from '../../lib/plain';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { myOrganisation } from '../../lib/myOrg';
import { Pick, usePick } from '../../components/Pick';
import Place from '../../components/Place';
import { CAUSES, HEARD, NEEDS, ORG_TYPES, inWords, joinPlace } from '../../lib/choices';
import { SoFar, SoFarLine } from '../../components/SoFar';
import { keepJoining } from '../../lib/joining';
import './Signup.css'; // Shared: other pages still use some of these classes

const STEPS = 4;

const OrganizationOnboarding: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const known = user?.user_metadata;

  const [step, setStep] = useState(1);
  const [name, setName] = useState<string>(known?.full_name || '');
  const [state, setState] = useState('');
  const [town, setTown] = useState('');
  const location = joinPlace(town, state);
  const type = usePick(ORG_TYPES, known?.org_type ? [known.org_type] : [], true);
  const [cac, setCac] = useState<string>(known?.cac_number || '');
  const work = usePick(CAUSES);
  const needs = usePick(NEEDS);
  const heard = usePick(HEARD, [], true);
  const [sent, setSent] = useState(false);
  const [sentCac, setSentCac] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // After a refresh the account arrives a moment later: fill in what they told us at sign-up
  useEffect(() => {
    if (!known) return;
    setName((was) => was || known.full_name || '');
    if (known.org_type) type.setPicked((was) => (was.length ? was : [known.org_type]));
    setCac((was) => was || known.cac_number || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the setters never change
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
      if (data?.org_type) type.setPicked([data.org_type]);
      if (data?.cac_number) setCac(data.cac_number);
      setSaved(data);
    });
    return () => { old = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the setters never change
  }, [userId, tries, navigate]);

  // Every step starts at its question
  useEffect(() => { window.scrollTo?.(0, 0); }, [step]);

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
          ...(location && { location }),
          ...(work.all.length && { focus_area: work.all.join(', ') }),
          ...(type.all[0] && { org_type: type.all[0] }),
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
      await keepJoining(user.id, { needs: needs.all, heard: heard.all[0] });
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
    if (step === 2) {
      setSentCac(true);
      if (focusFirstProblem(event.currentTarget, { cac: checkCac(cac) })) return;
    }
    if (step < STEPS) setStep(step + 1);
    else void finish();
  };

  if (failed) return <Stuck whole trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (user && saved === undefined) return <LoadingScreen cover message="Opening Ralvo" />;

  const card = {
    title: 'Your page so far', name: name.trim() || 'Your organisation', under: location, underEmpty: 'Where you are', of: 7,
    done: [name.trim(), location, type.all.length, work.all.length, cac.trim()].filter(Boolean).length,
    parts: [{ empty: 'What kind you are', said: inWords(type.all, ORG_TYPES) }, { empty: 'What you work on', said: inWords(work.all, CAUSES) }, { empty: 'Checked by Ralvo', said: cac.trim() ? ['CAC number added'] : [] }],
    foot: <><b>Volunteers read this</b> before they apply</>,
  };

  return (
    <AuthShell say="Build your page." person="ngo" navy welcome sofar={<SoFar {...card} />}>
      <SoFarLine {...card} />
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
            <Place state={state} town={town} onState={setState} onTown={setTown} />
          </>
        )}
        {step === 2 && (
          <>
            <h1>Tell us who you are</h1>
            <p className="r-sub">We check every organisation before it can post a gig.</p>
            <Pick label="Organisation type" pick={type} ask="What kind of organisation are you?" placeholder="Cooperative" />
            <Field id="cac" label="CAC registration number" hint="Leave it empty if you don’t have one" placeholder="RC1234567" value={cac} onChange={setCac} check={cac.trim() ? checkCac : undefined} sent={sentCac} />
            <p className="r-sub">No CAC number? Many groups don’t have one. After this, you can send us a letter instead.</p>
          </>
        )}
        {step === 3 && (
          <>
            <h1>What do you work on?</h1>
            <p className="r-sub">Pick any that fit. Volunteers will see this on your page.</p>
            <Pick label="What you work on" pick={work} ask="What else do you work on?" placeholder="Road safety" />
          </>
        )}
        {step === 4 && (
          <>
            <h1>What help do you need?</h1>
            <p className="r-sub">Pick any that fit. Only the Ralvo team sees this page.</p>
            <Problem>{problem}</Problem>
            <Pick label="What help you need" pick={needs} ask="What else do you need?" placeholder="Sign language interpreters" />
            <h2 className="pk-q">How did you hear about Ralvo?</h2>
            <Pick label="How did you hear about Ralvo?" pick={heard} other="Somewhere else" ask="Where did you hear about us?" placeholder="Radio" />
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
