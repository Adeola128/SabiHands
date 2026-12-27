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
import { CAUSES, DAYS, DOING, GOALS, HEARD, MODES, SKILLS, inWords, joinPlace, splitPlace } from '../../lib/choices';
import { keepJoining } from '../../lib/joining';
import { SoFar, SoFarLine } from '../../components/SoFar';
import { fitOf, isPicked } from '../../lib/fit';
import { isOver, nextOfEach } from '../../lib/gigs';
import { coverFor } from '../../redesign/helpers';
import './Signup.css'; // Shared: other pages still use some of these classes

const GIGS = 'Picks your gigs';
const PROFILE = 'Goes on your profile';
const STEPS = [
  { title: 'What brings you to Ralvo?', sub: 'Pick any that fit.', uses: [GIGS] },
  { title: 'What do you care about?', sub: 'Pick any that fit.', uses: [GIGS, PROFILE] },
  { title: 'What can you help with?', sub: 'Pick skills you have, or want to build. Add your own too.', uses: [GIGS, PROFILE] },
  { title: 'Where and when?', sub: 'So we show you gigs you can get to.', uses: [GIGS, PROFILE] },
  { title: 'Last two, about you', sub: 'Only the Ralvo team sees these. They help us make Ralvo better.', uses: [] },
];
const Mark: React.FC = () => <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#0B7A4B" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7" /></svg>;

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

  // The open gigs, so every answer shows what it does. Nothing waits for them.
  const [gigs, setGigs] = useState<any[]>([]);
  useEffect(() => {
    if (!userId) return;
    let old = false;
    void supabase.from('gigs').select('*, organizations(name)').eq('status', 'published').order('created_at', { ascending: false }).limit(100).then(({ data }) => {
      if (!old && data) setGigs(nextOfEach(data.filter((gig) => gig.title?.trim() && !isOver(gig))));
    });
    return () => { old = true; };
  }, [userId]);
  const me = { primary_goals: goals.all, interests: causes.all, skills: skills.all, location, pref_work_mode: mode, pref_availability: days };
  const fitting = gigs.map((gig) => ({ gig, ...fitOf(me, gig) })).filter((one) => isPicked(one.reasons)).sort((a, b) => b.score - a.score);

  // Every step starts at its question
  useEffect(() => { window.scrollTo?.(0, 0); }, [step]);

  const [ready, setReady] = useState(false);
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
        setReady(true);
        window.scrollTo?.(0, 0);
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

  const name = known?.full_name || user?.user_metadata?.full_name || 'You';
  const free = [mode && mode !== 'any' && MODES.find((one) => one.value === mode)?.label, days && DAYS.find((one) => one.value === days)?.label].filter(Boolean) as string[];
  const when = mode || days ? (free.length ? free : [MODES[0].label]) : [];
  const card = {
    title: 'Your profile so far', name, under: location, underEmpty: 'Where you are', of: 7,
    done: 1 + [causes.all.length, skills.all.length, location, mode || days].filter(Boolean).length,
    parts: [{ empty: 'What you care about', said: inWords(causes.all, CAUSES) }, { empty: 'What you can do', said: inWords(skills.all, SKILLS) }, { empty: 'When you’re free', said: when }],
    foot: fitting.length ? <><b>{fitting.length} open {fitting.length === 1 ? 'gig fits' : 'gigs fit'} you</b> so far</> : 'Your answers pick your gigs',
  };

  if (ready) {
    return (
      <AuthShell say="Nicely done." person="pair" welcome sofar={<SoFar {...card} />}>
        <div className="sf-done">
          <h1>{fitting.length ? 'Picked for you' : 'Your profile is started'}</h1>
          <p className="r-sub">{fitting.length ? 'From what you told us. You’ll find these on Home.' : 'We’ll use it to pick gigs for you.'}</p>
          <SoFar {...card} />
          {fitting.length ? (
            <ul className="sf-gigs">
              {fitting.slice(0, 3).map(({ gig, reasons }) => (
                <li key={gig.id}>
                  <img src={coverFor(gig.image_url, gig.id)} alt="" />
                  <div><strong>{gig.title.trim()}</strong><small>{gig.organizations?.name}</small>{reasons.slice(0, 2).map((reason) => <span key={reason}><Mark />{reason}</span>)}</div>
                </li>
              ))}
            </ul>
          ) : <p className="sf-none">No open gig fits yet. We’ll email you when a new one opens.</p>}
          <p className="sf-left">Two things make your profile stronger: <b>a photo</b> and <b>two lines about you</b>. Add them any time in Settings.</p>
          <button type="button" className="r-b r-pr" onClick={() => navigate('/find-me', { replace: true })}>Next</button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell say="Build your profile." person="pair" welcome sofar={<SoFar {...card} />}>
      <SoFarLine {...card} />
      <form onSubmit={next} key={step}>
        <p className="r-count">
          Step {step + 1} of {STEPS.length}
        </p>
        <h1>{STEPS[step].title}</h1>
        <p className="r-sub">{STEPS[step].sub}</p>
        {STEPS[step].uses.length > 0 && <ul className="sf-use" aria-label="What this does">{STEPS[step].uses.map((use) => <li key={use}><Mark />{use}</li>)}</ul>}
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
