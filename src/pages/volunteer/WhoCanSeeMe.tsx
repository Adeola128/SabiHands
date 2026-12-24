import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import Face from '../../components/Face';
import LoadingScreen from '../../components/LoadingScreen';
import { useAuth } from '../../contexts/AuthContext';
import { copyLink, count, freeLines, hoursOf, inState, NEEDS, PARTS, profileUrl } from '../../lib/people';
import type { PublicProfile, Visibility } from '../../lib/people';
import { plain } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import './WhoCanSeeMe.css';

/** What the volunteer has, whether it is hidden or not, so the preview can answer at once */
type Everything = Pick<PublicProfile, 'photo' | 'about' | 'skills' | 'education' | 'free' | 'mode' | 'work' | 'comments' | 'state'>;

const WhoCanSeeMe: React.FC = () => {
  const { user } = useAuth();
  const [me, setMe] = useState<Visibility | null | undefined>(undefined);
  const [all, setAll] = useState<Everything>({});
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let old = false;
    void (async () => {
      const [mine, own, page] = await Promise.all([
        supabase.rpc('my_visibility', undefined, { get: true }),
        supabase.from('volunteer_profiles').select('avatar_url, bio, skills, education, pref_availability, pref_work_mode').eq('user_id', user.id).maybeSingle(),
        supabase.rpc('public_profile', { who: user.id }, { get: true }),
      ]);
      if (old || mine.error || own.error || page.error) return; // the page says it didn’t load
      const free = (value?: string | null) => (value && value !== 'any' ? value : undefined);
      setAll({
        photo: own.data?.avatar_url || undefined, about: own.data?.bio?.trim() || undefined, skills: own.data?.skills ?? [], education: own.data?.education?.trim() || undefined,
        free: free(own.data?.pref_availability), mode: free(own.data?.pref_work_mode), work: page.data?.work, comments: page.data?.comments, state: page.data?.state,
      });
      setMe(mine.data);
    })();
    return () => { old = true; };
  }, [user]);

  if (me === undefined) return <LoadingScreen message="Opening your page" fullScreen />;
  if (me === null) return <div className="wcs"><section className="wcs-card"><h1>Set up your profile first</h1><p>Tell us a little about you, then choose who can see it.</p><Link className="wcs-btn" to="/dashboard/volunteer/settings">Set it up</Link></section></div>;

  const set = async (yes: boolean, adult = false) => {
    setBusy(true);
    const { data, error } = await supabase.rpc('let_people_find_me', { yes, adult });
    setBusy(false);
    if (error) return void toast.error(plain(error, 'We couldn’t change that. Try again.'));
    setMe(data);
    setAsking(false);
    toast.success(yes ? 'Your page is open' : 'Your page is private');
  };
  const flip = () => {
    if (busy) return;
    if (me.open) void set(false);
    else if (me.adult) void set(true);
    else setAsking(true);
  };
  const toggle = async (key: string) => {
    if (busy) return;
    const was = me.hidden;
    const hidden = was.includes(key) ? was.filter((one) => one !== key) : [...was, key];
    setMe({ ...me, hidden }); // the tick answers at once, and goes back if it couldn't be saved
    setBusy(true);
    const { error } = await supabase.from('volunteer_profiles').update({ hidden_sections: hidden }).eq('user_id', user!.id);
    if (error) {
      setMe({ ...me, hidden: was });
      toast.error(plain(error, 'We couldn’t change that. Try again.'));
    } else {
      const { data } = await supabase.rpc('my_visibility', undefined, { get: true });
      if (data) setMe(data);
    }
    setBusy(false);
  };

  const shows = (key: string) => !me.hidden.includes(key);
  const work = all.work ?? [];
  const lines: Record<string, string> = {
    work: work.length ? `${count(work.length, 'gig')}${hoursOf(work) ? `, ${count(hoursOf(work), 'hour')}` : ''}` : 'Ready for a first gig',
    comments: all.comments?.length ? count(all.comments.length, 'comment') : '',
    about: all.about ?? '',
    skills: (all.skills ?? []).slice(0, 4).join(', '),
    education: all.education ?? '',
    free: freeLines(all).join('. '),
  };
  const missing = NEEDS.filter(([key]) => me.missing.includes(key));

  return (
    <div className="wcs">
      <div className="wcs-main">
        <section className="wcs-card">
          <div className="wcs-top">
            <div><h1 id="open-label">Let people find me</h1><p role="status">{me.open ? 'On. Anyone with your link can see your page.' : 'Off. Only organisations you apply to can see your profile.'}</p></div>
            <button type="button" className="wcs-switch" role="switch" aria-checked={me.open} aria-labelledby="open-label" disabled={busy} onClick={flip}><i /></button>
          </div>
          {asking && !me.open && (
            <div className="wcs-ask">
              <p><b>Are you 18 or older?</b> Pages are only for adults. Yours stays private if you’re younger.</p>
              <div><button type="button" className="wcs-btn" disabled={busy} onClick={() => void set(true, true)}>Yes, I’m 18 or older. Open it</button><button type="button" className="wcs-btn wcs-line" onClick={() => setAsking(false)}>Not now</button></div>
            </div>
          )}
          {me.open && me.slug && (
            <div className="wcs-link"><span>ralvo.com.ng/volunteer/<b>{me.slug}</b></span><div><button type="button" className="wcs-btn wcs-line" onClick={() => void copyLink(profileUrl(me.slug!))}>Copy link</button><Link className="wcs-btn wcs-line" to={`/volunteer/${me.slug}`}>See it</Link></div></div>
          )}
        </section>

        <section className="wcs-card">
          <h2>What people see</h2>
          <p>Your name, state and headline always show while your page is open.</p>
          <div className="wcs-parts">
            {PARTS.map(([key, label]) => (
              <label key={key}><span>{label}</span><input type="checkbox" checked={shows(key)} onChange={() => void toggle(key)} /></label>
            ))}
          </div>
          <p className="wcs-never"><b>Never shown:</b> your phone number, email and CV.</p>
        </section>

        <section className={`wcs-card wcs-google${missing.length ? '' : ' wcs-done'}`}>
          <h2>{missing.length ? 'Not ready for Google yet' : 'Ready for Google'}</h2>
          <p>{missing.length ? 'Google lists a page only when there’s enough on it to be useful.' : me.open ? 'Your page can be listed. Google can take a few weeks to show it.' : 'Your page is full enough. Open it and Google can list it.'}</p>
          <ul>
            {NEEDS.map(([key, label]) => { const done = !me.missing.includes(key); return <li key={key} className={done ? 'on' : undefined}><i aria-hidden="true">{done ? '✓' : ''}</i>{label}<span className="wcs-sr">{done ? ', done' : ', not yet'}</span></li>; })}
          </ul>
          {missing.length > 0 && <Link className="wcs-btn" to="/dashboard/volunteer/settings">Finish my profile</Link>}
        </section>
      </div>

      <aside className="wcs-side">
        <h2>What a stranger sees</h2>
        <div className="wcs-peek rv">
          {me.open ? (
            <>
              <div className="wcs-cover"><img src="/images/redesign/cover.svg" alt="" /></div>
              <div className="wcs-body">
                <Face name={me.name} photo={shows('photo') ? all.photo : null} />
                <strong>{me.name}</strong>
                {me.headline && <p>{me.headline}</p>}
                {all.state && <p className="wcs-soft">{inState(all.state)}</p>}
                {PARTS.filter(([key]) => key !== 'photo' && shows(key) && lines[key]).map(([key, label]) => <div className="wcs-row" key={key}><b>{label}</b><p className="wcs-soft">{lines[key]}</p></div>)}
              </div>
            </>
          ) : (
            <div className="wcs-shut">
              <svg width="74" height="84" viewBox="0 0 74 84" aria-hidden="true"><path d="M10 78V37a27 27 0 0 1 54 0v41z" fill="#0B1238" /><rect x="50" y="42" width="6" height="12" rx="3" fill="#2BFFA0" /><path d="M2 80h70" stroke="#0B1238" strokeWidth="5" strokeLinecap="round" /></svg>
              <strong>This page isn’t open</strong>
              <p className="wcs-soft">They can’t tell whose page it is.</p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

export default WhoCanSeeMe;
