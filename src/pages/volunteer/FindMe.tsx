import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import Face from '../../components/Face';
import LoadingScreen from '../../components/LoadingScreen';
import SignInFirst from '../../components/SignInFirst';
import Stuck from '../../components/Stuck';
import { useAuth } from '../../contexts/AuthContext';
import { copyLink, list, NEEDS, profileUrl } from '../../lib/people';
import type { Visibility } from '../../lib/people';
import { plain } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import { AuthShell } from '../../redesign/AuthShell';
import '../../redesign/people.css';

const SHORT: Record<string, string> = { name: 'your full name', headline: 'a line on what you do', state: 'your state', skills: 'two skills', about: 'a few lines about you' };
const HOME = '/dashboard/volunteer';

/** Asked once, after sign-up or from Home. Nothing opens without a yes, and the yes is never ticked for them. */
const FindMe: React.FC = () => {
  const { user, role, loading, unreachable, checkAgain } = useAuth();
  const [me, setMe] = useState<Visibility | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState<'yes' | 'no' | ''>('');
  const [problem, setProblem] = useState('');
  const [said, setSaid] = useState<'yes' | 'no' | ''>('');
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let old = false;
    setFailed(false);
    void supabase.rpc('my_visibility', undefined, { get: true }).then(({ data, error }) => {
      if (old) return;
      if (error) return setFailed(true);
      setMe(data);
      setAdult(!!data?.adult);
    });
    return () => { old = true; };
  }, [userId, tries]);

  if (unreachable) return <Stuck whole trouble={navigator.onLine ? 'broken' : 'offline'} retry={checkAgain} />;
  if (loading) return <LoadingScreen cover message="Opening Ralvo" />;
  if (!user) return <SignInFirst />;
  if (failed) return <Stuck whole trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (me === undefined) return <LoadingScreen cover message="Opening Ralvo" />;
  if (me === null || (role && role !== 'volunteer')) return <AuthShell say="Not for you." person="ngo"><h1>This is for volunteers</h1><p className="r-sub">Organisations already have a public page.</p><Link className="r-b r-pr" to="/dashboard">Go to my Home</Link></AuthShell>;

  const answer = async (yes: boolean) => {
    if (busy) return;
    if (yes && !adult) {
      setProblem('Tick “I’m 18 or older” first. If you’re younger, choose “No, keep it private”.');
      document.getElementById('adult')?.focus();
      return;
    }
    setProblem('');
    setBusy(yes ? 'yes' : 'no');
    const { data, error } = await supabase.rpc('let_people_find_me', { yes, adult });
    setBusy('');
    if (error) return setProblem(`We couldn’t save your answer. ${plain(error, 'Try again in a moment.')}`);
    setMe(data);
    setSaid(yes ? 'yes' : 'no');
  };

  if (said) {
    const missing = NEEDS.filter(([key]) => me.missing.includes(key)).map(([key]) => SHORT[key]);
    return (
      <AuthShell say={said === 'yes' ? 'You’re open.' : 'Kept private.'} person="flag" welcome={said === 'yes'}>
        <Helmet><title>Let people find you? | Ralvo</title></Helmet>
        <h1>{said === 'yes' ? 'People can find you now' : 'Your page is private'}</h1>
        {said === 'yes' ? (
          <>
            <p className="r-sub">{missing.length ? `Your link works today. Add ${list(missing)} so Google can list your page too.` : 'Your link works today. Google can take a few weeks to show it.'}</p>
            <button type="button" className="r-find-link" onClick={() => void copyLink(profileUrl(me.slug ?? ''))}><span>ralvo.com.ng/volunteer/<b>{me.slug}</b></span><b>Copy</b></button>
            <Link className="r-b r-pr" to={missing.length ? `${HOME}/settings` : `/volunteer/${me.slug}`}>{missing.length ? 'Finish my profile' : 'See my page'}</Link>
          </>
        ) : (
          <p className="r-sub">Only organisations you apply to can see your profile. You can open it any time from your profile.</p>
        )}
        {said === 'yes' ? <p className="r-cen"><Link className="r-lk" to={HOME}>Go to Home</Link></p> : <Link className="r-b r-pr" to={HOME}>Go to Home</Link>}
      </AuthShell>
    );
  }

  return (
    <AuthShell say="Be found." person="flag" open={adult ? 0.6 : 0.2}>
      <Helmet><title>Let people find you? | Ralvo</title></Helmet>
      <h1 style={{ marginTop: 12 }}>Let people find you?</h1>
      <p className="r-sub">When someone searches your name, your Ralvo page can come up. Same for NGOs looking for what you do.</p>
      <div className="rv r-ask">
        <div className="r-ask-top"><Face name={me.name} photo={me.photo} /><div><b>{me.name}</b><p>{me.headline || 'What you do will show here'}</p></div></div>
        <p><b>People see</b> your name, photo, state, headline, skills, causes, education, free days, what you wrote about yourself, and gigs and comments from organisations. You can hide parts of it.</p>
        <p><b>Nobody sees</b> your phone number, email or CV.</p>
      </div>
      <label className="r-adult" htmlFor="adult"><input id="adult" type="checkbox" checked={adult} onChange={(event) => { setAdult(event.target.checked); setProblem(''); }} />I’m 18 or older</label>
      {problem && <p className="r-ask-bad" role="alert">{problem}</p>}
      <button type="button" className="r-b r-pr" aria-busy={busy === 'yes'} disabled={!!busy} onClick={() => void answer(true)}>{busy === 'yes' ? 'Opening your page' : 'Yes, let people find me'}</button>
      <button type="button" className="r-b r-gg2" aria-busy={busy === 'no'} disabled={!!busy} onClick={() => void answer(false)}>{busy === 'no' ? 'Saving' : 'No, keep it private'}</button>
      <p className="r-cen" style={{ marginTop: 14 }}>You can change this any time. <Link className="r-lk" to="/privacy#s4">How we use it</Link></p>
    </AuthShell>
  );
};

export default FindMe;
