import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { AuthShell } from '../../redesign/AuthShell';
import { Choices, Problem, Send } from '../../redesign/fields';
import { plainError } from '../../redesign/validation';
import { plain } from '../../lib/plain';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { Pick, usePick } from '../../components/Pick';
import Place from '../../components/Place';
import { CAUSES, DAYS, DOING, GOALS, HEARD, MODES, SKILLS, joinPlace, splitPlace } from '../../lib/choices';
import { keepJoining } from '../../lib/joining';
import './Signup.css'; // Shared: other pages still use some of these classes

const STEPS = [
  { title: 'What brings you to Ralvo?', sub: 'Pick any that fit.' },
  { title: 'What do you care about?', sub: 'Pick any that fit. We’ll use them to match you with gigs.' },
  { title: 'What can you help with?', sub: 'Pick skills you have, or want to build. Add your own too.' },
  { title: 'Where and when?', sub: 'So we show you gigs you can get to.' },
  { title: 'Last two, about you', sub: 'Only the Ralvo team sees these. They help us make Ralvo better.' },
];

const VolunteerOnboarding: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState(0);
  const goals = usePick(GOALS);
  const causes = usePick(CAUSES);
  const skills = usePick(SKILLS);
  const doing = usePick(DOING, [], true);
  const heard = usePick(HEARD, [], true);
  const [state, setState] = useState('');
  const [town, setTown] = useState('');
  const [mode, setMode] = useState('');
  const [days, setDays] = useState('');
  const location = joinPlace(town, state);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // Never start over for someone who already told us these things
  const [known, setKnown] = useState<{ full_name?: string } | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let old = false;
    setFailed(false);
    void supabase.from('volunteer_profiles').select('full_name, location, primary_goals, interests, skills').eq('user_id', userId).maybeSingle().then(({ data, error }) => {
      if (old) return;
      if (error) return setFailed(true);
      if (data?.primary_goals?.length || data?.interests?.length) {
        navigate('/dashboard/volunteer', { replace: true });
        return;
      }
      if (Array.isArray(data?.skills)) skills.setPicked((was) => (was.length ? was : data.skills));
      if (data?.location) {
        const saved = splitPlace(data.location);
        setState((was) => was || saved.state);
        setTown((was) => was || saved.town);
      }
      setKnown(data);
    });
    return () => { old = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the setters never change
  }, [userId, tries, navigate]);

  const last = step === STEPS.length - 1;
  const answered = [goals.all.length, causes.all.length, skills.all.length, location || mode || days, doing.all.length || heard.all.length][step];

  const finish = async () => {
    if (!user) {
      setProblem('You’re signed out. Sign in again to finish.');
      return;
    }
    setProblem('');
    setBusy(true);
    try {
      // Only what they answered, so nothing already saved is wiped
      const answers = {
        ...(location && { location }),
        ...(goals.all.length && { primary_goals: goals.all }),
        ...(causes.all.length && { interests: causes.all }),
        ...(skills.all.length && { skills: skills.all }),
        ...(mode && { pref_work_mode: mode }),
        ...(days && { pref_availability: days }),
      };
      const name = user.user_metadata?.full_name || 'Volunteer';
      // Their page is made when they join. The database refuses an upsert without a name,
      // even when the name is already saved, so change the page if it's there and make it if not.
      const { error } = !known
        ? await supabase.from('volunteer_profiles').insert({ user_id: user.id, full_name: name, ...answers })
        : Object.keys(answers).length || !known.full_name
          ? await supabase.from('volunteer_profiles').update({ ...(!known.full_name && { full_name: name }), ...answers }).eq('user_id', user.id)
          : { error: null };
      if (error) throw error;
      await keepJoining(user.id, { doing: doing.all[0], heard: heard.all[0] });
      await supabase.auth.updateUser({ data: { onboarding_complete: true } });

      const pendingGig = localStorage.getItem('pendingGigApply');
      if (pendingGig) {
        localStorage.removeItem('pendingGigApply');
        navigate(`/dashboard/volunteer/gigs/${pendingGig}/apply`, { replace: true });
      } else {
        navigate('/find-me', { replace: true });
      }
    } catch (error) {
      console.error('Could not save the profile', error);
      setProblem(`We couldn’t save that. ${plain(error, plainError(null))}`);
      setBusy(false);
    }
  };

  const next = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (last) void finish();
    else setStep(step + 1);
  };

  if (failed) return <Stuck whole trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (user && known === undefined) return <LoadingScreen cover message="Opening Ralvo" />;

  return (
    <AuthShell say="You’re in." person="pair" welcome>
      <form onSubmit={next} key={step}>
        <p className="r-count">
          Step {step + 1} of {STEPS.length}
        </p>
        <h1>{STEPS[step].title}</h1>
        <p className="r-sub">{STEPS[step].sub}</p>
        <Problem>{problem}</Problem>
        {step === 0 && <Pick label={STEPS[0].title} pick={goals} ask="What else brings you here?" placeholder="Type it here" />}
        {step === 1 && <Pick label={STEPS[1].title} pick={causes} ask="What else do you care about?" placeholder="Road safety" />}
        {step === 2 && <Pick label={STEPS[2].title} pick={skills} ask="What else can you do?" placeholder="Hairdressing, sign language" />}
        {step === 3 && (
          <>
            <Place state={state} town={town} onState={setState} onTown={setTown} />
            <h2 className="pk-q">How do you want to help?</h2>
            <Choices label="How do you want to help?" options={MODES} chosen={[mode]} onToggle={(value) => setMode(value === mode ? '' : value)} />
            <h2 className="pk-q">When are you free?</h2>
            <Choices label="When are you free?" options={DAYS} chosen={[days]} onToggle={(value) => setDays(value === days ? '' : value)} />
          </>
        )}
        {step === 4 && (
          <>
            <h2 className="pk-q">What do you do now?</h2>
            <Pick label="What do you do now?" pick={doing} ask="Tell us in your own words" placeholder="Raising my children" />
            <h2 className="pk-q">How did you hear about Ralvo?</h2>
            <Pick label="How did you hear about Ralvo?" pick={heard} other="Somewhere else" ask="Where did you hear about us?" placeholder="Radio" />
          </>
        )}
        <Send busy={busy} busyLabel="Saving">
          {last ? 'Finish' : answered ? 'Next' : 'Skip for now'}
        </Send>
        {step > 0 && (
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

export default VolunteerOnboarding;
