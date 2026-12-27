import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Award, CalendarDays, Check, MapPin } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { plain } from '../../lib/plain';
import { DAYS, SKILLS, inWords } from '../../lib/choices';
import { fitOf } from '../../lib/fit';
import { isRemoteGig } from '../../lib/gigs';
import { sayDay } from '../../lib/place';
import CvLink from '../../components/CvLink';
import ConfirmModal from '../../components/ConfirmModal';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { Back, Face } from '../../components/gig/parts';
import './ReviewApplicants.css';

type Group = 'pending' | 'accepted' | 'declined';
const GROUPS: [Group, string][] = [['pending', 'Waiting'], ['accepted', 'Accepted'], ['declined', 'Declined']];
const safe = (url?: string | null) => (url ? (/^https?:\/\//i.test(url) ? url : `https://${url}`) : '');
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const ReviewApplicants: React.FC = () => {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [gig, setGig] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [done, setDone] = useState<Record<string, { gigs: number; hours: number }>>({});
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [tries, setTries] = useState(0);
  const [group, setGroup] = useState<Group>('pending');
  const [only, setOnly] = useState<'near' | 'free' | 'before' | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [ask, setAsk] = useState<{ ids: string[]; to: 'accepted' | 'declined' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState('');
  const here = `/dashboard/org/gigs/${id}`;

  const load = useCallback(async () => {
    const [found, asked, people, history] = await Promise.all([
      supabase.from('gigs').select('*').eq('id', id).maybeSingle(),
      supabase.from('gig_questions').select('*').eq('gig_id', id),
      supabase.from('applications').select('*, volunteer_profiles(full_name, avatar_url, headline, bio, location, skills, interests, pref_availability, pref_work_mode), application_answers(question_id, answer_text)').eq('gig_id', id).order('applied_at'),
      supabase.rpc('applicants_done', { gig: id }),
    ]);
    if (found.error || people.error || !found.data) return setStatus('failed');
    setGig(found.data);
    setQuestions(asked.data ?? []);
    setRows(people.data ?? []);
    setDone(history.data ?? {});
    setStatus('ready');
  }, [id]);
  useEffect(() => { setStatus('loading'); void load(); }, [load, tries]);

  // The people who fit best come first, then whoever applied first
  const people = useMemo(() => rows.map((row) => {
    const who = [row.volunteer_profiles].flat()[0] ?? {};
    const wanted: string[] = (gig?.skills_required ?? []).map((one: string) => one.trim().toLowerCase());
    const skills = inWords(who.skills ?? [], SKILLS);
    const helps = skills.filter((one, i) => wanted.includes(one.toLowerCase()) || wanted.includes(String(who.skills[i]).toLowerCase()));
    const weekend = gig?.date_start ? [0, 6].includes(new Date(new Date(gig.date_start).getTime() + 3600000).getUTCDay()) : null;
    const before = done[row.volunteer_id] ?? null;
    return {
      row, who, before, helps, name: who.full_name?.trim() || 'Volunteer',
      skills: [...helps, ...skills.filter((one) => !helps.includes(one))],
      near: !!gig && !isRemoteGig(gig) && fitOf({ location: who.location }, { location: gig.location }).reasons.length > 0,
      // Only when they told us. "Any day" is a yes for every day.
      free: weekend === null || !who.pref_availability ? null : who.pref_availability === 'any' || (who.pref_availability === 'weekends') === weekend,
      score: gig ? fitOf(who, gig).score + helps.length + (before ? 1 : 0) : 0,
    };
  }).sort((a, b) => b.score - a.score), [rows, gig, done]);

  if (status === 'loading') return <LoadingScreen message="Opening applications" fullScreen={false} />;
  if (status === 'failed') return <Stuck trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;

  const inGroup = (which: Group) => people.filter((one) => one.row.status === which);
  const accepted = inGroup('accepted').length;
  const places: number | null = gig.volunteers_needed;
  const left = places === null ? null : Math.max(0, places - accepted);
  const all = inGroup(group);
  const FILTERS = ([['near', 'Near the gig'], ['free', 'Free that day'], ['before', 'Done a gig before']] as const)
    .map(([key, label]) => ({ key, label, n: all.filter((one) => !!one[key]).length })).filter(({ n }) => n > 0 && n < all.length);
  const shown = only ? all.filter((one) => !!one[only]) : all;
  const chosen = picked.filter((one) => shown.some(({ row }) => row.id === one));
  const nameOf = (one: string) => people.find(({ row }) => row.id === one)?.name ?? 'This person';

  const answer = async (ids: string[], to: 'accepted' | 'declined') => {
    if (busy) return;
    setBusy(true);
    const { data, error } = await supabase.from('applications').update({ status: to }).in('id', ids).eq('status', 'pending').select('id');
    setBusy(false);
    setAsk(null);
    if (error) return void toast.error(plain(error, 'That didn’t save. Nobody was told anything. Try again.'));
    const changed = (data ?? []).map((one) => one.id);
    if (!changed.length) {
      toast.error('Someone already answered, or they pulled out. Here’s the latest.');
      return void load();
    }
    setRows((was) => was.map((row) => (changed.includes(row.id) ? { ...row, status: to } : row)));
    setPicked((was) => was.filter((one) => !changed.includes(one)));
    const who = changed.length === 1 ? nameOf(changed[0]) : count(changed.length, 'person', 'people');
    setTold(to === 'accepted' ? `We’ve told ${who}. They have 3 days to say yes.` : `We’ve told ${who}.`);
  };
  /** Accepting goes straight through unless it fills more places than there are */
  const accept = (ids: string[]) => (left !== null && ids.length > left ? setAsk({ ids, to: 'accepted' }) : void answer(ids, 'accepted'));

  const message = async (volunteer: string) => {
    if (!user || busy) return;
    setBusy(true);
    const { data: old } = await supabase.from('conversations').select('id').or(`and(user1_id.eq.${user.id},user2_id.eq.${volunteer}),and(user1_id.eq.${volunteer},user2_id.eq.${user.id})`).limit(1);
    const { data: fresh, error } = old?.length ? { data: old[0], error: null } : await supabase.from('conversations').insert({ user1_id: user.id, user2_id: volunteer, gig_id: id }).select('id').single();
    setBusy(false);
    if (error || !fresh) return void toast.error(plain(error, 'We couldn’t open the chat. Try again.'));
    navigate(`/dashboard/messages?chat=${fresh.id}`);
  };

  const over = ask?.to === 'accepted' ? accepted + ask.ids.length : 0;

  return (
    <div className="gp ap">
      <Back to={here}>Back to the gig</Back>
      <header className="gp-head">
        <h1>Who wants to help</h1>
        <p>{gig.title}. {places === null ? `${count(accepted, 'person', 'people')} accepted` : accepted > places ? `${accepted} people for ${count(places, 'place')}` : `${accepted} of ${count(places, 'place')} filled`}.</p>
      </header>

      <div className="ap-tabs" role="group" aria-label="Which applications">
        {GROUPS.map(([key, label]) => <button key={key} type="button" aria-pressed={group === key} onClick={() => { setGroup(key); setOnly(null); setPicked([]); }}>{label}<span>{inGroup(key).length}</span></button>)}
      </div>

      {told && <p className="ap-told" role="status"><Check size={19} strokeWidth={3} aria-hidden="true" />{told}</p>}
      {group === 'pending' && left === 0 && all.length > 0 && <p className="ap-full">All {count(places!, 'place')} are filled. You can still take a few more, in case someone doesn’t come.</p>}

      {(FILTERS.length > 0 || (group === 'pending' && shown.length > 1)) && (
        <div className="ap-bar">
          {FILTERS.map(({ key, label, n }) => <button key={key} type="button" className="ap-only" aria-pressed={only === key} onClick={() => setOnly(only === key ? null : key)}>{label}<span>{n}</span></button>)}
          {group === 'pending' && shown.length > 1 && <button type="button" className="gp-link ap-all" onClick={() => setPicked(chosen.length === shown.length ? [] : shown.map(({ row }) => row.id))}>{chosen.length === shown.length ? 'Untick everyone' : `Tick all ${shown.length}`}</button>}
        </div>
      )}

      {!shown.length && (
        <section className="gp-card ap-none">
          <h2>{group === 'pending' ? (rows.length ? 'You’ve answered everyone' : 'Nobody has applied yet') : group === 'accepted' ? 'Nobody accepted yet' : 'Nobody declined'}</h2>
          <p className="gp-soft">{group === 'pending' && !rows.length ? 'Share the gig so more people see it. We’ll email you when someone applies.' : 'New applications show under Waiting.'}</p>
          <div><Link className="gp-btn small light" to={here}>Open the gig</Link></div>
        </section>
      )}

      <ul className="ap-list">
        {shown.map(({ row, who, name, near, free, before, skills, helps }) => {
          const answers = (row.application_answers ?? []).map((one: any) => ({ ...one, asked: questions.find((q) => q.id === one.question_id)?.question_text })).filter((one: any) => one.asked);
          const cv = row.status !== 'withdrawn' && (row.resume_url || row.cv_url);
          const days = who.pref_availability === 'any' ? 'Free any day' : who.pref_availability ? `Free on ${inWords([who.pref_availability], DAYS)[0]?.toLowerCase()}` : '';
          const more = answers.length > 0 || cv || row.linkedin_url || row.portfolio_url || who.bio || (row.pitch ?? '').length > 150;
          const ticked = picked.includes(row.id);
          return (
            <li key={row.id} className={`ap-one${ticked ? ' on' : ''}`}>
              <div className="ap-who">
                {row.status === 'pending' && shown.length > 1 && <label className="ap-tick"><input type="checkbox" checked={ticked} onChange={() => setPicked(ticked ? picked.filter((one) => one !== row.id) : [...picked, row.id])} /><span className="sr-only">Choose {name}</span></label>}
                <Face name={name} picture={who.avatar_url} />
                <div>
                  <h2><Link to={`/dashboard/org/volunteers/${row.volunteer_id}`}>{name}</Link></h2>
                  <p>{who.headline?.trim() || `Applied ${sayDay(row.applied_at)}`}</p>
                </div>
              </div>
              <ul className="ap-facts">
                <li className={near ? 'yes' : ''}><MapPin size={17} aria-hidden="true" />{who.location?.trim() || 'Town not given'}</li>
                <li className={free ? 'yes' : free === false ? 'no' : ''}><CalendarDays size={17} aria-hidden="true" />{days || 'Free days not given'}{free === false && ', and this gig isn’t'}</li>
                <li className={before ? 'yes' : ''}><Award size={17} aria-hidden="true" />{before ? `${count(before.gigs, 'gig')} finished on Ralvo${before.hours ? `, ${count(before.hours, 'hour')}` : ''}` : 'This would be their first gig'}</li>
              </ul>
              {skills.length > 0 && <p className="ap-skills"><b>Can help with</b> {skills.slice(0, 5).map((one, i) => <React.Fragment key={one}>{i > 0 && ', '}{helps.includes(one) ? <mark>{one}</mark> : one}</React.Fragment>)}{skills.length > 5 && ` and ${skills.length - 5} more`}</p>}
              {row.pitch?.trim() && <p className="ap-said">“{row.pitch.trim().length > 150 ? `${row.pitch.trim().slice(0, 140).replace(/\s\S*$/, '')}…` : row.pitch.trim()}”</p>}
              {more && (
                <details>
                  <summary>Everything they sent</summary>
                  <div className="ap-more">
                    {(row.pitch ?? '').trim().length > 150 && <div><h3>Why they want to come</h3><p className="gp-long">{row.pitch}</p></div>}
                    {answers.map((one: any) => <div key={one.question_id}><h3>{one.asked}</h3><p className="gp-long">{one.answer_text || 'No answer'}</p></div>)}
                    {who.bio && <div><h3>About them</h3><p className="gp-long">{who.bio}</p></div>}
                    <div className="ap-links">
                      {cv && <CvLink address={cv} className="gp-btn small light" style={{ background: '#fff', padding: '10px 20px', font: '700 15px/1.25 var(--sans)' }}>Open their CV</CvLink>}
                      {row.linkedin_url && <a className="gp-btn small light" href={safe(row.linkedin_url)} target="_blank" rel="noopener noreferrer nofollow">LinkedIn</a>}
                      {row.portfolio_url && <a className="gp-btn small light" href={safe(row.portfolio_url)} target="_blank" rel="noopener noreferrer nofollow">Their work</a>}
                    </div>
                  </div>
                </details>
              )}
              <div className="ap-act">
                {row.status === 'pending' && <><button type="button" className="gp-btn small" disabled={busy} onClick={() => accept([row.id])}>Accept</button><button type="button" className="gp-btn small light" disabled={busy} onClick={() => setAsk({ ids: [row.id], to: 'declined' })}>Decline</button></>}
                {row.status === 'accepted' && <><button type="button" className="gp-btn small light" disabled={busy} onClick={() => void message(row.volunteer_id)}>Message</button><Link className="gp-btn small light" to={`${here}/volunteers/${row.id}`}>Open their place</Link></>}
              </div>
            </li>
          );
        })}
      </ul>

      {chosen.length > 0 && (
        <div className="ap-go" role="region" aria-label="People you ticked">
          <button type="button" className="gp-btn mint" disabled={busy} onClick={() => accept(chosen)}>{busy ? 'Saving' : `Accept ${chosen.length}`}</button>
          <button type="button" className="gp-btn light" disabled={busy} onClick={() => setAsk({ ids: chosen, to: 'declined' })}>Decline {chosen.length}</button>
        </div>
      )}

      <ConfirmModal
        isOpen={!!ask}
        title={!ask ? '' : ask.to === 'declined' ? `Decline ${ask.ids.length === 1 ? nameOf(ask.ids[0]) : `${ask.ids.length} people`}?` : `That’s ${over} people for ${count(places ?? 0, 'place')}`}
        message={!ask ? '' : ask.to === 'declined' ? 'We’ll email them now, and you can’t undo it.' : `You asked for ${places} and you’ve accepted ${accepted}. Take extra people only if there’s work for all of them, or you expect some not to come.`}
        confirmText={ask?.to === 'declined' ? 'Yes, decline' : ask?.ids.length === 1 ? 'Accept anyway' : `Accept all ${ask?.ids.length ?? ''}`}
        cancelText="Go back"
        isProcessing={busy}
        calm={ask?.to === 'accepted'}
        onCancel={() => setAsk(null)}
        onConfirm={() => ask && void answer(ask.ids, ask.to)}
      />
    </div>
  );
};

export default ReviewApplicants;
