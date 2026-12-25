import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { AuthShell } from '../../redesign/AuthShell';
import { Choices, Field, Problem, Send } from '../../redesign/fields';
import { plainError } from '../../redesign/validation';
import { plain } from '../../lib/plain';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import './Signup.css'; // Shared: other pages still use some of these classes

// `value` is what is saved and matched against gigs. Only change `label`.
const same = (value: string) => ({ value, label: value });

const GOALS = [
  { value: 'Gain practical experience', label: 'Get experience' },
  { value: 'Help my local community', label: 'Help my community' },
  { value: 'Meet like-minded people', label: 'Meet people' },
  { value: 'Build my professional portfolio', label: 'Build my portfolio' },
];
const CAUSES = [
  { value: 'Education & Mentorship', label: 'Education and mentorship' },
  { value: 'Tech Empowerment', label: 'Tech' },
  { value: 'Environment & Climate', label: 'Environment' },
  { value: 'Health & Wellness', label: 'Health' },
  { value: 'Poverty Alleviation', label: 'Fighting poverty' },
  { value: 'Arts & Culture', label: 'Arts and culture' },
];
const SKILLS = [
  { value: 'Web/App Development', label: 'Web and app development' },
  { value: 'Design & UI/UX', label: 'Design' },
  { value: 'Social Media & Marketing', label: 'Social media and marketing' },
  { value: 'Physical Event Support', label: 'Helping at events' },
  { value: 'Writing & Content', label: 'Writing' },
  { value: 'Data Entry & Admin', label: 'Data entry and admin' },
  same('Project Management'),
];

const STEPS = [
  { title: 'What brings you to Ralvo?', sub: 'Pick any that fit.' },
  { title: 'What do you care about?', sub: 'Pick any that fit. We’ll use them to match you with gigs.' },
  { title: 'What can you help with?', sub: 'Pick skills you have, or want to build.' },
  { title: 'Where are you?', sub: 'We’ll look for gigs near you.' },
];

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

const VolunteerOnboarding: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState(0);
  const [goals, setGoals] = useState<string[]>([]);
  const [causes, setCauses] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [location, setLocation] = useState('');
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
      setSkills((was) => (was.length ? was : Array.isArray(data?.skills) ? data.skills : []));
      setLocation((was) => was || data?.location || '');
      setKnown(data);
    });
    return () => { old = true; };
  }, [userId, tries, navigate]);

  const last = step === STEPS.length - 1;
  const answered = [goals.length, causes.length, skills.length, location.trim().length][step] > 0;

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
        ...(location.trim() && { location: location.trim() }),
        ...(goals.length && { primary_goals: goals }),
        ...(causes.length && { interests: causes }),
        ...(skills.length && { skills }),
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
        {step === 0 && <Choices label={STEPS[0].title} options={GOALS} chosen={goals} onToggle={(v) => setGoals(toggle(goals, v))} />}
        {step === 1 && <Choices label={STEPS[1].title} options={CAUSES} chosen={causes} onToggle={(v) => setCauses(toggle(causes, v))} />}
        {step === 2 && <Choices label={STEPS[2].title} options={SKILLS} chosen={skills} onToggle={(v) => setSkills(toggle(skills, v))} />}
        {step === 3 && (
          <Field
            id="location"
            label="City or town"
            placeholder="Ibadan"
            autoComplete="address-level2"
            value={location}
            onChange={setLocation}
          />
        )}
        <Send busy={busy} busyLabel="Saving">
          {last ? 'Show me gigs' : answered ? 'Next' : 'Skip for now'}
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
