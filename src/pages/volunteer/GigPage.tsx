import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Check, MapPin } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import { letterMark } from '../../redesign/helpers';
import { gigClock, isRemoteGig } from '../../lib/gigs';
import { LEFT_WHY, addDays, callRule, cleanLink, dayValue, daysLeft, daysTo, dueDate, loadPlace, loadVersions, needsWork, placeState, sayDay } from '../../lib/place';
import type { Place, Version } from '../../lib/place';
import { Asked, Back, Files, Now, Stars, Steps, Versions } from '../../components/gig/parts';
import HelpBox from '../../components/help/HelpBox';
import type { Choice } from '../../components/help/HelpBox';
import HelpWrite from '../../components/help/HelpWrite';
import Wrong from '../../components/help/Wrong';
import { isAsk, useMyHelp } from '../../lib/help';
import { Broke } from '../../lib/plain';
import { GigChat } from '../../components/gig/GigChat';
import { FilePicker } from '../../components/gig/FilePicker';

const MINE = '/dashboard/volunteer/my-gigs';
type Do = 'send' | 'time' | 'leave' | 'no' | 'help';
const FORMATS: Record<string, string> = { file: 'a file', link: 'a link', text: 'a few words' };
const listOf = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`);

/** Runs one action, shows what went wrong in place, and stops double taps */
const useAct = () => {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const act = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(error);
    }
    setBusy(false);
  };
  return { busy, problem, act };
};
interface FormProps { place: Place; org: string; done: (words: string, to?: string) => Promise<void> }

const Head: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => <header className="gp-head"><h1>{title}</h1>{children && <p>{children}</p>}</header>;

const SendWork: React.FC<FormProps & { userId: string }> = ({ place, org, done, userId }) => {
  const gig = place.gig!;
  const formats = gig.submission_formats?.length ? gig.submission_formats : ['text'];
  const keep = `ralvo:work:${place.id}`;
  const [form, setForm] = useState<{ files: string[]; link: string; note: string }>(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(keep) ?? 'null');
      if (kept && Array.isArray(kept.files)) return { files: kept.files, link: String(kept.link ?? ''), note: String(kept.note ?? '') };
    } catch { /* nothing kept */ }
    return { files: place.work?.file_urls ?? [], link: place.work?.drive_link ?? '', note: place.work?.content ?? '' };
  });
  const [uploading, setUploading] = useState(false);
  const { busy, problem, act } = useAct();
  useEffect(() => {
    try { localStorage.setItem(keep, JSON.stringify(form)); } catch { /* storage is full or off */ }
  }, [keep, form]);
  const textOnly = formats.length === 1 && formats[0] === 'text';

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    void act(async () => {
      const link = cleanLink(form.link);
      if (form.link.trim() && !link) throw new Error('That link doesn’t look right. Copy the whole address, starting with https.');
      if (!form.files.length && !link && !form.note.trim()) throw new Error(textOnly ? 'Write your work in the box first.' : 'Add your work first.');
      if (!formats.includes('text') && !form.files.length && !link) throw new Error(`Add ${listOf(formats.map((one) => FORMATS[one] ?? one))} first.`);
      const row = { content: form.note.trim() || null, drive_link: link || null, file_urls: form.files };
      const again = () => supabase.from('submissions').update(row).eq('application_id', place.id).select('id');
      let answer: { data: any[] | null; error: any } = place.work ? await again() : await supabase.from('submissions').insert({ ...row, application_id: place.id, volunteer_id: userId, gig_id: place.gig_id }).select('id');
      if (answer.error?.code === '23505') answer = await again(); // already sent from another phone
      if (answer.error?.code === 'P0001') throw new Error(answer.error.message);
      if (answer.error) throw new Broke('Your work didn’t send. Check your network and try again.');
      if (!answer.data?.length) throw new Error('They’ve already answered this work. Go back to the gig to see what they said.');
      try { localStorage.removeItem(keep); } catch { /* nothing kept */ }
      await done('Your work is in!');
    });
  };

  return (
    <>
      <Head title={place.work ? 'Send a new version' : 'Send your work'}>{gig.submission_notes?.trim() ? undefined : `They asked for ${listOf(formats.map((one) => FORMATS[one] ?? one))}.`}</Head>
      <form className="gp-stack" onSubmit={send}>
        {gig.submission_notes?.trim() && <section className="gp-card"><h3>How they want it</h3><p className="gp-long">{gig.submission_notes}</p></section>}
        {place.work?.status === 'rejected' && place.work.feedback && <section className="gp-now warn solo"><div><strong>What to change</strong><div className="gp-now-text"><Asked text={place.work.feedback} /></div></div></section>}
        <section className="gp-card">
          {formats.includes('file') && <FilePicker files={form.files} folder="submissions" onBusy={setUploading} onChange={(change) => setForm((all) => ({ ...all, files: change(all.files) }))} />}
          {formats.includes('link') && <label className="gp-field"><span>Link to your work</span><input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://drive.google.com/…" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} /><small>Check that anyone with the link can open it.</small></label>}
          <label className="gp-field"><span>{textOnly ? 'Your work' : <>Tell them about it <small>if you like</small></>}</span><textarea rows={textOnly ? 10 : 4} maxLength={20000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        </section>
        {gig.done_when?.length > 0 && <section className="gp-card"><h3>Before you send, check that</h3><ul className="gp-checks">{gig.done_when.map((one) => <li key={one}><Check size={19} strokeWidth={3} aria-hidden="true" />{one}</li>)}</ul></section>}
        <Wrong error={problem} page="Send your work" application={place.id} saved="Your work is saved on this phone, so nothing is lost." />
        <button className="gp-btn wide" disabled={busy || uploading}>{uploading ? 'Adding your files' : busy ? 'Sending' : `Send to ${org}`}</button>
        <p className="gp-note">We save this on your phone as you go, so you won’t lose it if your data drops.</p>
      </form>
    </>
  );
};

const MoreTime: React.FC<FormProps> = ({ place, org, done }) => {
  const due = dueDate(place);
  const from = due && due > new Date() ? due : new Date();
  const [pick, setPick] = useState<string>(dayValue(3, from));
  const [own, setOwn] = useState(false);
  const [why, setWhy] = useState('');
  const { busy, problem, act } = useAct();
  return (
    <>
      <Head title="How much more time?">{due && `It ${due < new Date() ? 'was' : 'is'} due on ${sayDay(due, true)}.`}</Head>
      <form className="gp-stack" onSubmit={(e) => { e.preventDefault(); void act(async () => { if (!pick) throw new Error('Pick a day.'); await callRule('ask_more_time', { application: place.id, until: pick, why }); await done(`We’ve asked ${org}`); }); }}>
        <section className="gp-card">
          <fieldset className="gp-picks"><legend className="sr-only">New day</legend>
            {[3, 5, 7].map((days) => { const day = dayValue(days, from); return <label key={days} className={`gp-pick${!own && pick === day ? ' on' : ''}`}><input type="radio" name="day" checked={!own && pick === day} onChange={() => { setOwn(false); setPick(day); }} /><span>{days === 7 ? 'One week' : `${days} days`}</span><small>{sayDay(`${day}T12:00:00+01:00`)}</small></label>; })}
            <label className={`gp-pick${own ? ' on' : ''}`}><input type="radio" name="day" checked={own} onChange={() => setOwn(true)} /><span>Another day</span></label>
            {own && <input type="date" aria-label="Another day" value={pick} min={dayValue(1, from)} max={dayValue(60)} onChange={(e) => setPick(e.target.value)} />}
          </fieldset>
          <label className="gp-field"><span>What happened? <small>if you like</small></span><textarea rows={3} maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        </section>
        <Wrong error={problem} page="Ask for more time" application={place.id} />
        <button className="gp-btn wide" disabled={busy}>{busy ? 'Asking' : `Ask ${org}`}</button>
        <p className="gp-note">If they don’t answer in 2 days, you get the new date.</p>
      </form>
    </>
  );
};

const Leave: React.FC<FormProps> = ({ place, org, done }) => {
  const skilled = needsWork(place.gig);
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const { busy, problem, act } = useAct();
  const unsafe = why === 'unsafe';
  return (
    <>
      <Head title="Need to stop?">That’s okay. Tell them early so they can find someone else.</Head>
      <form className="gp-stack" onSubmit={(e) => { e.preventDefault(); void act(async () => { if (!why) throw new Error('Choose a reason first.'); await callRule('leave_gig', { application: place.id, why, note }); await done(unsafe ? 'You’re off this gig. We’ll contact you.' : 'You’ve left this gig'); }); }}>
        <section className="gp-card">
          <fieldset className="gp-reasons"><legend>Why?</legend>
            {Object.entries(LEFT_WHY).map(([key, label]) => <label key={key}><input type="radio" name="why" checked={why === key} onChange={() => setWhy(key)} />{key === 'no_time' && !skilled ? 'I can’t make it that day' : label}</label>)}
          </fieldset>
          <label className="gp-field"><span>{unsafe ? 'What happened?' : skilled ? 'Anything that helps the next person?' : 'Anything they should know?'} <small>if you like</small></span><textarea rows={3} maxLength={1000} value={note} placeholder={!unsafe && skilled ? 'A link to what you’ve done so far, for example' : undefined} onChange={(e) => setNote(e.target.value)} /></label>
          <p className="gp-soft">{unsafe ? `Only the Ralvo team reads this. ${org} will see that you left and that you kept the reason private.` : `${org} will read this.`}</p>
        </section>
        {unsafe && <p className="gp-error">If you’re in danger now, leave and call 112.</p>}
        <Wrong error={problem} page="Leave a gig" application={place.id} />
        <button className="gp-btn wide" disabled={busy}>{busy ? 'Leaving' : 'Leave this gig'}</button>
        {skilled && !unsafe && !place.more_time_asked_at && <Link className="gp-btn light wide" to="?do=time">Ask for more time instead</Link>}
      </form>
    </>
  );
};

const SayNo: React.FC<FormProps> = ({ place, org, done }) => {
  const { busy, problem, act } = useAct();
  return (
    <>
      <Head title="Give up your place?">{org} will offer it to someone else. You can’t get it back yourself.</Head>
      <div className="gp-stack">
        <Wrong error={problem} page="Give up your place" application={place.id} />
        <button className="gp-btn wide" disabled={busy} onClick={() => void act(async () => { await callRule('confirm_place', { application: place.id, yes: false }); await done('Thanks for telling them early', MINE); })}>{busy ? 'Telling them' : 'Yes, give it to someone else'}</button>
        <Link className="gp-btn light wide" to="?">Keep my place</Link>
      </div>
    </>
  );
};

const Help: React.FC<FormProps & { userId: string; onSent: () => void }> = ({ place, userId, onSent }) => (
  <>
    <Head title="Ask Ralvo to look">Our team reads this, looks at the gig and answers you in Help.</Head>
    <section className="gp-card"><HelpWrite person={userId} kind="question" page="My gig" application={place.id} first={place.gig?.cancelled_at && place.work ? 'They cancelled the gig after I sent my work. Please check it.' : ''} onSent={onSent} /></section>
  </>
);

const RateThem: React.FC<{ place: Place; org: string; userId: string }> = ({ place, org, userId }) => {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [state, setState] = useState<'asking' | 'open' | 'done'>('asking');
  const { busy, problem, act } = useAct();
  const them = place.gig!.organizations?.user_id;
  useEffect(() => {
    void supabase.from('reviews').select('id').eq('gig_id', place.gig_id).eq('reviewer_id', userId).limit(1).then(({ data }) => setState(data?.length ? 'done' : 'open'));
  }, [place.gig_id, userId]);
  if (state !== 'open' || !them) return null;
  return (
    <section className="gp-card o3">
      <h2>How were they to work with?</h2>
      <Stars value={stars} onChange={setStars} label={`Rate ${org}`} />
      {stars > 0 && (
        <>
          <label className="gp-field"><span>Say why <small>if you like. Other volunteers can read it</small></span><textarea rows={2} maxLength={600} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
          <Wrong error={problem} page="Rate an organisation" application={place.id} />
          <button className="gp-btn small" disabled={busy} onClick={() => void act(async () => { const { error } = await supabase.from('reviews').insert({ gig_id: place.gig_id, reviewer_id: userId, reviewee_id: them, rating: stars, comment: comment.trim() }); if (error) throw new Broke('That didn’t save. Try again.'); toast.success('Thank you. It helps the next volunteer.'); setState('done'); })}>Send</button>
        </>
      )}
    </section>
  );
};

const GigPage: React.FC = () => {
  const { applicationId = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const doing = params.get('do') as Do | null;
  const [place, setPlace] = useState<Place | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'none' | 'failed'>('loading');
  const { busy, problem, act } = useAct();
  const { list: questions, reload: reloadHelp } = useMyHelp(user?.id);
  const [asking, setAsking] = useState(false);
  const { hash } = useLocation();

  const load = useCallback(async () => {
    try {
      const found = await loadPlace(applicationId);
      if (!found || found.volunteer_id !== user?.id) return setStatus('none');
      setVersions(found.work ? await loadVersions(found.work.id) : []);
      setPlace(found);
      setStatus('ready');
    } catch {
      setStatus((now) => (now === 'ready' ? now : 'failed'));
    }
  }, [applicationId, user?.id]);
  useEffect(() => { if (user) void load(); }, [load, user]);
  // They may answer while this page is open on another tab or a locked phone
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [load]);
  useEffect(() => { window.scrollTo(0, 0); setAsking(false); }, [doing]);
  useEffect(() => { if (hash === '#help' && status === 'ready') document.getElementById('help')?.scrollIntoView({ block: 'start' }); }, [hash, status]);

  const done = async (words: string, to?: string) => {
    await load();
    toast.success(words);
    navigate(to ?? `${MINE}/${applicationId}`, { replace: true });
  };

  if (status === 'loading') return <LoadingScreen message="Opening your gig" fullScreen={false} />;
  if (status !== 'ready' || !place) {
    return (
      <div className="gp narrow"><Head title={status === 'failed' ? 'We couldn’t open this gig' : 'This gig isn’t in your list'}>{status === 'failed' ? 'Check your network and try again.' : 'You may be signed in with a different account.'}</Head>
        {status === 'failed' ? <button className="gp-btn" onClick={() => { setStatus('loading'); void load(); }}>Try again</button> : <Link className="gp-btn" to={MINE}>See my gigs</Link>}</div>
    );
  }

  const { gig, work } = place;
  const state = placeState(place);
  const { key, due } = state;
  const org = gig?.organizations?.name ?? 'the organisation';
  const skilled = needsWork(gig);
  const remote = isRemoteGig(gig ?? {});
  const canSend = skilled && ['work', 'changes', 'late', 'checking', 'ralvo', 'changed', 'confirm'].includes(key);
  const canLeave = ['confirm', 'changed', 'work', 'changes', 'late', 'soon', 'checkin'].includes(key) || (key === 'checking' && skilled);
  const canAskTime = skilled && ['work', 'changes', 'late', 'changed'].includes(key) && !place.more_time_asked_at;
  const waiting = questions?.find((one) => one.application_id === place.id && !isAsk(one) && one.kind !== 'unsafe' && !one.closed);
  const helped = !!waiting;

  const forms: Record<Do, React.ReactNode> = {
    send: canSend && gig && user ? <SendWork place={place} org={org} done={done} userId={user.id} /> : null,
    time: canAskTime ? <MoreTime place={place} org={org} done={done} /> : null,
    leave: canLeave ? <Leave place={place} org={org} done={done} /> : null,
    no: key === 'confirm' ? <SayNo place={place} org={org} done={done} /> : null,
    help: gig && user && (!helped || asking) ? <Help place={place} org={org} done={done} userId={user.id} onSent={() => { setAsking(true); void reloadHelp(); }} /> : null,
  };
  if (doing && forms[doing]) return <div className="gp narrow"><Back to={`${MINE}/${place.id}`}>Back to the gig</Back>{forms[doing]}</div>;

  const say = (yes: boolean, words: string) => void act(async () => { await callRule('confirm_place', { application: place.id, yes }); await load(); toast.success(words); });
  const checkIn = () => void act(async () => { await callRule('check_in', { application: place.id }); await load(); });
  const wrong = <Wrong error={problem} page="My gig" application={place.id} />;
  const formats = listOf((gig?.submission_formats ?? ['text']).map((one) => FORMATS[one] ?? one));
  const place_ = gig?.location?.trim();
  const map = place_ && !remote ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place_)}` : '';
  const askRalvo = waiting ? <p>Ralvo has your question. <Link to={`/dashboard/help/${waiting.id}`} style={{ color: 'inherit', fontWeight: 700 }}>See it in Help</Link></p> : null;
  const helpLink = !helped && <Link className="gp-link" to="?do=help">Ask Ralvo to look</Link>;
  const reopen = due ? addDays(due, 3) : null;
  const timeAsked = place.more_time_asked_at ? `You asked for more time, until ${sayDay(place.more_time_until, true)}. If they don’t answer by ${sayDay(addDays(place.more_time_asked_at, 2), true)}, you get it.` : '';

  let now: React.ReactNode;
  switch (key) {
    case 'gone': now = <Now tone="warn" tag="Closed" title="This gig isn’t on Ralvo any more" actions={<Link className="gp-btn" to="/dashboard/volunteer/gigs">Find another gig</Link>}><p>Our team took it down. It doesn’t count against you.</p></Now>; break;
    case 'left': now = (
      <Now tone="them" tag="Closed" when={sayDay(place.withdrawn_at)} title={place.left_why === 'no_answer' ? 'Your place went back to them' : place.left_why === 'late' ? 'They gave your place to someone else' : 'You left this gig'} actions={<Link className="gp-btn" to="/dashboard/volunteer/gigs">Find another gig</Link>}>
        <p>{place.left_why === 'no_answer' ? 'You didn’t say if you were still free within 3 days. Next time, one tap keeps it.' : place.left_why === 'late' ? 'Nothing came in 3 days after the deadline. You can still message them if something happened.' : 'Thanks for telling them. There’s always another one.'}</p>
      </Now>); break;
    case 'cancelled': now = (
      <Now tone="warn" tag="Cancelled" when={sayDay(gig!.cancelled_at)} title={`${org} cancelled this gig`} actions={<><Link className="gp-btn" to="/dashboard/volunteer/gigs">Find another gig</Link>{work && !helped && <Link className="gp-btn light" to="?do=help">Ask Ralvo to check my work</Link>}</>}>
        {gig!.cancel_reason && <p className="gp-long">“{gig!.cancel_reason}”</p>}
        {work && (askRalvo ?? <p>You’d already sent work. Our team can check it, and you can still get your certificate.</p>)}
      </Now>); break;
    case 'done': now = (
      <Now tone="done" tag="Finished" when={place.hours ? `${place.hours} ${place.hours === 1 ? 'hour' : 'hours'}` : undefined} title="You did it. Your certificate is ready."
        actions={<><Link className="gp-btn mint" to={`/dashboard/volunteer/certificates/${place.certificate!.id}`}>Open my certificate</Link><a className="gp-link" target="_blank" rel="noreferrer" href={`https://www.linkedin.com/profile/add?${new URLSearchParams({ startTask: 'CERTIFICATION_NAME', name: `Volunteer: ${gig?.title ?? 'Ralvo gig'}`, organizationName: 'Ralvo', certUrl: `https://www.ralvo.com.ng/verify/${place.certificate!.code}`, certId: place.certificate!.code })}`}>Add it to LinkedIn</a></>}>
        {work?.feedback && <p className="gp-long">“{work.feedback}” {org}</p>}
      </Now>); break;
    case 'approved': now = <Now tone="them" tag="Their turn" title={skilled && work ? `${org} approved your work` : `${org} confirmed you came`}><p>Your certificate comes next. We’ll tell you when they give it.</p></Now>; break;
    case 'confirm': now = (
      <Now tone="you" tag="Your turn" when={due ? `Answer by ${sayDay(due, true)}` : undefined} title="They picked you! Are you still free?" actions={<><button className="gp-btn" disabled={busy} onClick={() => say(true, 'Great, you’re in!')}>{busy ? 'Saving' : 'Yes, I’ll do it'}</button><Link className="gp-btn light" to="?do=no">No, I can’t now</Link></>}>
        <p>{skilled
          ? `${gig!.hours_required ? `It’s about ${gig!.hours_required} ${gig!.hours_required === 1 ? 'hour' : 'hours'} of work` : 'You work on it when it suits you'}${dueDate(place) ? `, sent by ${sayDay(dueDate(place), true)}` : ''}.`
          : `It’s on ${gig!.date_start ? `${sayDay(gig!.date_start, true)} at ${gigClock(gig!.date_start)}` : 'a date you agree together'}${place_ ? `, ${remote ? 'online' : `at ${place_}`}` : ''}.`}</p>{wrong}
      </Now>); break;
    case 'changed': now = (
      <Now tone="warn" tag="Your turn" title="They changed this gig. Is it still okay?" actions={<><button className="gp-btn" disabled={busy} onClick={() => say(true, 'Thanks, you’re still in')}>{busy ? 'Saving' : 'Yes, that’s fine'}</button><Link className="gp-btn light" to="?do=leave">No, I need to stop</Link></>}>
        {place.gig_change?.date && <p><b>{skilled ? 'New deadline' : 'New date'}:</b> {sayDay(place.gig_change.date[1], true)}{!skilled && `, ${gigClock(place.gig_change.date[1])}`}{place.gig_change.date[0] && `. It was ${sayDay(place.gig_change.date[0], true)}${!skilled ? `, ${gigClock(place.gig_change.date[0])}` : ''}`}</p>}
        {place.gig_change?.place && <p><b>New place:</b> {place.gig_change.place[1] || 'to agree'}{place.gig_change.place[0] && `. It was ${place.gig_change.place[0]}`}</p>}
        {place.gig_change?.brief && <p>They changed what they need. Read it again below.</p>}{wrong}
      </Now>); break;
    case 'work': now = (
      <Now tone="you" tag="Your turn" when={due ? daysLeft(due) : undefined} title={due ? `Send your work by ${sayDay(due, true)}` : 'Send your work when it’s ready'} actions={<><Link className="gp-btn" to="?do=send">Send your work</Link>{canAskTime && <Link className="gp-link" to="?do=time">I need more time</Link>}</>}>
        <p>{timeAsked || `They want ${formats}.`}</p>
      </Now>); break;
    case 'changes': now = (
      <Now tone="you" tag="Your turn" when={due ? daysLeft(due) : undefined} title="They asked for changes" actions={<><Link className="gp-btn" to="?do=send">Send a new version</Link>{canAskTime && <Link className="gp-link" to="?do=time">I need more time</Link>}{(work?.rounds ?? 0) >= 2 && helpLink}</>}>
        <Asked text={work?.feedback} />{due && <p>Send it again by {sayDay(due, true)}.</p>}{timeAsked && <p>{timeAsked}</p>}{askRalvo}
      </Now>); break;
    case 'late': now = (
      <Now tone="warn" tag="Late" when={`Due ${sayDay(due)}`} title="You can still send it" actions={<><Link className="gp-btn" to="?do=send">Send your work</Link><Link className="gp-btn light" to="?do=time">Give a new date</Link></>}>
        {work?.feedback && <Asked text={work.feedback} />}
        <p>{org} is waiting. Send it now or tell them when it will come. {reopen && (reopen > new Date() ? `After ${sayDay(reopen, true)} they can give your place to someone else.` : 'They can now give your place to someone else.')}</p>
      </Now>); break;
    case 'checking': now = (
      <Now tone="them" tag="Their turn" when={due ? (daysTo(due) > 0 ? `${daysTo(due)} ${daysTo(due) === 1 ? 'day' : 'days'} to answer` : 'They should answer today') : undefined} title={`Your work is with ${org}`} actions={<Link className="gp-btn light" to="?do=send">Send a newer version</Link>}>
        <p>They have until {sayDay(due, true)} to approve it or ask for changes. We’ll tell you as soon as they do.</p>{askRalvo}
      </Now>); break;
    case 'ralvo': now = (
      <Now tone="them" tag="Ralvo is helping" when="5 days, no answer" title="They haven’t answered, so we’ve stepped in">
        <p>We’re contacting {org}. If we can’t reach them by {sayDay(addDays(work!.ralvo_at!, 5), true)}, our team checks your work. If it’s good, you still get your certificate.</p>
      </Now>); break;
    case 'soon': now = (
      <Now tone="them" tag="You’re in" when={gig!.date_start ? (daysTo(gig!.date_start) === 0 ? 'Today' : `${daysTo(gig!.date_start)} ${daysTo(gig!.date_start) === 1 ? 'day' : 'days'} to go`) : undefined} title={gig!.date_start ? `See you on ${sayDay(gig!.date_start, true)}, ${gigClock(gig!.date_start)}` : 'Agree a date with them'} actions={map ? <a className="gp-btn light" href={map} target="_blank" rel="noreferrer"><MapPin size={18} aria-hidden="true" />Open in Maps</a> : undefined}>
        <p>{gig!.date_start ? `${place_ && !remote ? `${place_}. ` : ''}Check-in opens on this page one hour before.` : 'They haven’t set one yet. Send them a message below.'}</p>
      </Now>); break;
    case 'checkin': now = (
      <Now tone="you" tag="Your turn" when={`${daysTo(gig!.date_start!) === 0 ? 'Today' : sayDay(gig!.date_start)}, ${gigClock(gig!.date_start)}`} title={remote ? 'Check in when you start' : 'Check in when you get there'} actions={<><button className="gp-btn" disabled={busy} onClick={checkIn}><MapPin size={19} aria-hidden="true" />{busy ? 'Checking you in' : 'I’m here'}</button>{map && <a className="gp-link" href={map} target="_blank" rel="noreferrer">Open in Maps</a>}</>}>
        {place_ && !remote && <p>{place_}</p>}{wrong}
      </Now>); break;
    case 'here': now = <Now tone="them" tag="Checked in" when={gigClock(place.checked_in_at)} title="You’re in. Have a good one!"><p>{org} confirms you came, then you get your certificate.</p></Now>; break;
    case 'missed': now = <Now tone="them" tag="Their turn" title="Did you go?" actions={!helped ? <Link className="gp-btn light" to="?do=help">Ask Ralvo to look</Link> : undefined}><p>You didn’t check in here. If you were there, message {org} below so they can mark you present.</p>{askRalvo}</Now>; break;
    case 'absent': now = <Now tone="warn" tag="Finished" title="They marked you as not there" actions={!helped ? <Link className="gp-btn light" to="?do=help">Ask Ralvo to look</Link> : undefined}><p>If that’s wrong, message {org} below or ask us to look.</p>{askRalvo}</Now>; break;
  }

  const chat = gig?.organizations && user && key !== 'confirm';
  const when = gig?.date_start ? `It’s on ${sayDay(gig.date_start, true)}, ${gigClock(gig.date_start)}${gig.date_end ? ` to ${gigClock(gig.date_end)}` : ''}${place_ ? `, ${remote ? 'online' : `at ${place_}`}` : ''}.` : 'They haven’t set a day yet.';
  const running = !['gone', 'left', 'cancelled', 'done'].includes(key);
  const choices: Choice[] = [
    ...(running ? [{ key: 'reply', label: 'They haven’t replied to me', text: <p>Want us to remind them? {org} gets an email and an alert from Ralvo now, asking them to answer you.</p>, act: { label: 'Ask them to reply', ask: 'reply' as const } }] : []),
    ...(canLeave ? [{ key: 'leave', label: skilled ? 'I can’t do this any more' : 'I can’t come any more', text: <p>Tell them as early as you can, so they can find someone else. Your place goes back to them.</p>, act: { label: skilled ? 'Leave this gig' : 'Tell them I can’t come', to: key === 'confirm' ? '?do=no' : '?do=leave' } }] : []),
    ...(canAskTime ? [{ key: 'time', label: 'I need more time', text: <p>Pick a new day. If they don’t answer in 2 days, you get it.</p>, act: { label: 'Ask for more time', to: '?do=time' } }] : []),
    ...(running && !skilled && !['here', 'missed', 'absent', 'approved'].includes(key) ? [{ key: 'when', label: 'I’m not sure when or where', text: <p>{when} Is that not what they told you?</p>, act: { label: 'Ask them to confirm', ask: 'when' as const } }] : []),
    ...(key === 'done' ? [{ key: 'certificate', label: 'Something’s wrong on my certificate' }] : key === 'left' ? [] : [{ key: 'work', label: skilled ? 'My work or my certificate' : 'My certificate' }]),
  ];
  return (
    <div className="gp">
      <Back to={MINE}>My gigs</Back>
      <div className="gp-grid">
        <div className="gp-col">
          <header className="gp-head" style={{ paddingBottom: 0 }}>
            <h1>{gig?.title ?? 'A gig that was taken down'}</h1>
            {gig && <p className="gp-org"><img src={gig.organizations?.logo_url || letterMark(org)} alt="" />{org}, {remote ? 'remote' : 'in person'}</p>}
          </header>
          {now}
          {key === 'done' && user && gig && <RateThem place={place} org={org} userId={user.id} />}
          {gig && (
            <section className="gp-card o3" style={['checking', 'ralvo', 'done', 'approved'].includes(key) ? { order: 4 } : undefined}>
              <h2>What they need</h2>
              <p className="gp-long">{gig.description}</p>
              {gig.done_when?.length > 0 && <><h3>It’s done when</h3><ul className="gp-checks">{gig.done_when.map((one) => <li key={one}><Check size={19} strokeWidth={3} aria-hidden="true" />{one}</li>)}</ul></>}
              {gig.submission_notes?.trim() && skilled && <><h3>How to send it</h3><p className="gp-long">{gig.submission_notes}</p></>}
              <Files files={gig.brief_files} />
            </section>
          )}
          {skilled && (versions.length > 0 || canSend) && key !== 'confirm' && (
            <section className="gp-card o4" style={['checking', 'ralvo', 'done', 'approved'].includes(key) ? { order: 3 } : undefined}>
              <h2>Your work</h2>
              {versions.length ? <Versions versions={versions} mine /> : <p className="gp-soft">Nothing sent yet. We keep every version you send here.</p>}
            </section>
          )}
          {gig && user && <div className="o8"><HelpBox key={hash} person={user.id} application={place.id} them={org} page="My gig" choices={choices} asked={questions ?? []} open={hash === '#help'} onSent={() => void reloadHelp()} /></div>}
        </div>
        <aside className="gp-col">
          {gig && !['left', 'cancelled'].includes(key) && <Steps state={state} skilled={skilled} />}
          {chat && <GigChat me={user.id} them={gig.organizations!.user_id} name={org} gigId={gig.id} id="messages" />}
          {key === 'confirm' && <section className="gp-card o5"><h2>Messages</h2><p className="gp-soft">You can message them here once you say yes.</p></section>}
          {gig && (
            <section className="gp-card o6">
              <h2>Dates</h2>
              <dl className="gp-facts">
                {place.decided_at && <div><dt>Accepted</dt><dd>{sayDay(place.decided_at)}</dd></div>}
                {skilled ? <div><dt>Send by</dt><dd>{dueDate(place) ? sayDay(dueDate(place)) : 'To agree'}</dd></div> : <div><dt>When</dt><dd>{gig.date_start ? `${sayDay(gig.date_start)}, ${gigClock(gig.date_start)}${gig.date_end ? ` to ${gigClock(gig.date_end)}` : ''}` : 'To agree'}</dd></div>}
                {!skilled && place_ && <div><dt>Where</dt><dd>{map ? <a href={map} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{place_}</a> : place_}</dd></div>}
                {skilled && <div><dt>They answer</dt><dd>{work?.status === 'pending' ? `by ${sayDay(addDays(work.submitted_at, 5))}` : 'in 5 days or less'}</dd></div>}
              </dl>
            </section>
          )}
          {place.left_note && key === 'left' && <section className="gp-card o6"><h2>What you told them</h2><p className="gp-long">{place.left_note}</p></section>}
          {canLeave && key !== 'confirm' && key !== 'changed' && <Link className="gp-link o7" to="?do=leave">{skilled ? 'I can’t do this gig anymore' : 'I can’t make it'}</Link>}
        </aside>
      </div>
    </div>
  );
};

export default GigPage;
