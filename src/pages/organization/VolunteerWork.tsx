import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Minus, Plus, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import { generateSeoUrl } from '../../utils/url';
import { addDays, callRule, dayValue, daysTo, dueDate, loadPlace, loadVersions, needsWork, orgView, placeState, sayDay } from '../../lib/place';
import type { Place, Version } from '../../lib/place';
import { Asked, Back, Face, Files, Now, Stars, Steps, Versions } from '../../components/gig/parts';
import HelpBox from '../../components/help/HelpBox';
import type { Choice } from '../../components/help/HelpBox';
import HelpWrite from '../../components/help/HelpWrite';
import Wrong from '../../components/help/Wrong';
import { isAsk, useMyHelp } from '../../lib/help';
import { GigChat } from '../../components/gig/GigChat';

/** One volunteer on one gig, for the organisation: read the work, then approve it or ask for changes */
const VolunteerWork: React.FC = () => {
  const { id = '', applicationId = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const doing = params.get('do');
  const [place, setPlace] = useState<Place | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'none'>('loading');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const [changes, setChanges] = useState<string[]>(['', '']);
  const [by, setBy] = useState(dayValue(4));
  const [hours, setHours] = useState(0);
  const [stars, setStars] = useState(0);
  const [thanks, setThanks] = useState('');
  const { list: questions, reload: reloadHelp } = useMyHelp(user?.id);
  const [asking, setAsking] = useState(false);
  const { hash } = useLocation();
  const gigPage = `/dashboard/org/gigs/${id}`;
  const here = `${gigPage}/volunteers/${applicationId}`;

  const load = useCallback(async () => {
    try {
      const found = await loadPlace(applicationId);
      if (!found || found.gig?.organizations?.user_id !== user?.id) return setStatus('none');
      setVersions(found.work ? await loadVersions(found.work.id) : []);
      setPlace(found);
      setStatus('ready');
    } catch {
      setStatus('none');
    }
  }, [applicationId, user?.id]);
  useEffect(() => { if (user) void load(); }, [load, user]);
  useEffect(() => {
    if (!place?.gig) return;
    setHours(place.gig.hours_required || 1);
    // Asking for changes shouldn't take away days they already had
    const due = dueDate(place);
    if (due && dayValue(0, due) > dayValue(4)) setBy(dayValue(0, due));
  }, [place?.gig?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo(0, 0); setProblem(null); setAsking(false); }, [doing]);
  useEffect(() => { if (hash === '#help' && status === 'ready') document.getElementById('help')?.scrollIntoView({ block: 'start' }); }, [hash, status]);

  if (status === 'loading') return <LoadingScreen message="Opening their work" fullScreen={false} />;
  if (status === 'none' || !place?.gig) return <div className="gp narrow"><header className="gp-head"><h1>We couldn’t open this</h1><p>Check your network, or go back to the gig and try again.</p></header><Link className="gp-btn" to={gigPage}>Back to the gig</Link></div>;

  const { gig, work } = place;
  const name = place.person?.full_name ?? 'Volunteer';
  const short = name.split(' ')[0];
  const state = placeState(place);
  const view = orgView(place, state);
  const skilled = needsWork(gig);
  const waiting = questions?.find((one) => one.application_id === place.id && !isAsk(one) && one.kind !== 'unsafe' && !one.closed);
  const helped = !!waiting;
  const roundsLeft = 2 - (work?.rounds ?? 0);
  const pending = work?.status === 'pending';

  const run = async (action: () => Promise<unknown>, words: string, to = gigPage) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await action();
      toast.success(words);
      if (to === here) await load();
      navigate(to, { replace: true });
    } catch (error) {
      setProblem(error);
    }
    setBusy(false);
  };
  const wrong = <Wrong error={problem} page="A volunteer’s work" application={place.id} />;
  const page = (title: string, intro: React.ReactNode, body: React.ReactNode) => <div className="gp narrow"><Back to={here}>Back to {short}</Back><header className="gp-head"><h1>{title}</h1><p>{intro}</p></header>{body}</div>;

  if (doing === 'approve' && pending) {
    return page(`Give ${short} the certificate`, `This finishes the gig for ${short}. The certificate goes to them straight away.`, (
      <form className="gp-stack" onSubmit={(e) => { e.preventDefault(); void run(() => callRule('answer_work', { submission: work.id, approve: true, comments: thanks, hours, stars: stars || null }), `Done. ${short} has the certificate.`); }}>
        <section className="gp-card gp-hours">
          <span><h3>Hours</h3><span className="gp-soft">{gig.hours_required ? `You planned ${gig.hours_required}` : 'How long it took'}</span></span>
          <div><button type="button" aria-label="One hour less" disabled={hours <= 1} onClick={() => setHours(hours - 1)}><Minus size={20} /></button><output aria-live="polite">{hours}</output><button type="button" aria-label="One hour more" disabled={hours >= 500} onClick={() => setHours(hours + 1)}><Plus size={20} /></button></div>
        </section>
        <section className="gp-card">
          <h2>How was {short}’s work?</h2>
          <Stars value={stars} onChange={setStars} label={`Rate ${name}`} />
          <label className="gp-field"><span>Say thank you <small>if you like. {stars ? 'It shows on their profile' : `Only ${short} sees it`}</small></span><textarea rows={3} maxLength={600} value={thanks} onChange={(e) => setThanks(e.target.value)} /></label>
        </section>
        {wrong}
        <button className="gp-btn wide" disabled={busy}>{busy ? 'Sending the certificate' : 'Approve and send certificate'}</button>
      </form>
    ));
  }
  if (doing === 'changes' && pending && roundsLeft > 0) {
    return page('What should change?', 'One thing per line is easiest to follow.', (
      <form className="gp-stack" onSubmit={(e) => { e.preventDefault(); void run(() => callRule('answer_work', { submission: work.id, approve: false, comments: changes.map((one) => one.trim()).filter(Boolean).join('\n'), send_by: by || null }), `Sent. ${short} will make the changes.`); }}>
        <section className="gp-card">
          {changes.map((one, i) => (
            <div className="gp-say" key={i} style={{ gridTemplateColumns: '20px minmax(0, 1fr) auto', alignItems: 'center' }}>
              <strong>{i + 1}</strong>
              <input type="text" aria-label={`Change ${i + 1}`} maxLength={400} value={one} placeholder={i ? 'Add another' : 'What to change'} onChange={(e) => setChanges((all) => { const next = all.map((old, n) => (n === i ? e.target.value : old)); return next[next.length - 1].trim() && next.length < 8 ? [...next, ''] : next; })} />
              {changes.length > 2 && i < changes.length - 1 ? <button type="button" className="gp-link" aria-label={`Remove change ${i + 1}`} onClick={() => setChanges((all) => all.filter((_, n) => n !== i))}><X size={19} /></button> : <span />}
            </div>
          ))}
          <label className="gp-field"><span>New date</span><input type="date" value={by} min={dayValue(1)} max={dayValue(60)} onChange={(e) => setBy(e.target.value)} /></label>
        </section>
        {wrong}
        <button className="gp-btn wide" disabled={busy || !changes.some((one) => one.trim())}>{busy ? 'Sending' : `Send to ${short}`}</button>
        <p className="gp-note">{roundsLeft === 1 ? 'This is the last round of changes. After this, approve the work or ask Ralvo to look.' : 'Volunteers give their time for free, so you can ask for changes twice.'}</p>
      </form>
    ));
  }
  if (doing === 'date' && skilled && ['late', 'work', 'changes'].includes(state.key)) {
    return page('Give a new date', dueDate(place) ? `It was due ${sayDay(dueDate(place), true)}.` : `When should ${short} send it?`, (
      <form className="gp-stack" onSubmit={(e) => { e.preventDefault(); void run(() => callRule('give_new_date', { application: place.id, until: by }), `${short} has until ${sayDay(`${by}T12:00:00+01:00`)}`); }}>
        <section className="gp-card"><label className="gp-field"><span>New date</span><input type="date" required value={by} min={dayValue(1)} max={dayValue(60)} onChange={(e) => setBy(e.target.value)} /></label></section>
        {wrong}<button className="gp-btn wide" disabled={busy || !by}>{busy ? 'Saving' : 'Give this date'}</button>
      </form>
    ));
  }
  if (doing === 'reopen' && view.can === 'open') {
    return page('Open this place again?', `${short} will be told that the place went to someone else. You can then accept another person who applied.`, (
      <div className="gp-stack">{wrong}<button className="gp-btn wide" disabled={busy} onClick={() => void run(() => callRule('open_place', { application: place.id }), 'The place is open again')}>{busy ? 'Opening' : 'Yes, open the place'}</button><Link className="gp-btn light wide" to={`${here}?do=date`}>Give {short} a new date instead</Link></div>
    ));
  }
  if (doing === 'help' && user && (!helped || asking)) {
    return page('Ask Ralvo to look', 'Our team reads this, looks at the work and answers you in Help.', (
      <section className="gp-card"><HelpWrite person={user.id} kind="question" page="A volunteer’s work" application={place.id} onSent={() => { setAsking(true); void reloadHelp(); }} /></section>
    ));
  }

  const answer = (yes: boolean) => void run(() => callRule('answer_more_time', { application: place.id, yes }), yes ? `${short} has the new date` : 'The first date stays. We’ve told them.', here);
  const profile = `/volunteer/${generateSeoUrl(name, place.volunteer_id)}`;
  const answerBy = work ? addDays(work.submitted_at, 5) : null;
  let now: React.ReactNode;
  if (pending) {
    now = (
      <Now tone={state.key === 'ralvo' ? 'warn' : 'you'} tag="Your turn" when={state.key === 'ralvo' ? 'Overdue' : daysTo(answerBy!) > 0 ? `${daysTo(answerBy!)} ${daysTo(answerBy!) === 1 ? 'day' : 'days'} to answer` : 'Answer today'} title={`Check ${short}’s work`}
        actions={<><Link className="gp-btn" to="?do=approve">Approve and give certificate</Link>{roundsLeft > 0 ? <Link className="gp-btn light" to="?do=changes">Ask for changes</Link> : !helped && <Link className="gp-btn light" to="?do=help">Ask Ralvo to look</Link>}</>}>
        <p>{state.key === 'ralvo' ? 'It’s been more than 5 days, so Ralvo is helping. You can still answer now.' : roundsLeft > 0 ? `Sent ${sayDay(work.submitted_at, true)}. Please answer by ${sayDay(answerBy, true)}.` : 'You’ve asked for changes twice. If it still isn’t right, ask us to look.'}</p>{waiting && <p>Ralvo has your question. <Link to={`/dashboard/help/${waiting.id}`} style={{ color: 'inherit', fontWeight: 700 }}>See it in Help</Link></p>}
      </Now>
    );
  } else if (view.can === 'time') {
    now = <Now tone="warn" tag="Your turn" title={`${short} needs until ${sayDay(place.more_time_until, true)}`} actions={<><button className="gp-btn" disabled={busy} onClick={() => answer(true)}>Give the time</button><button className="gp-btn light" disabled={busy} onClick={() => answer(false)}>Say no</button></>}>{place.more_time_why && <p className="gp-long">“{place.more_time_why}”</p>}<p>If you don’t answer by {sayDay(addDays(place.more_time_asked_at!, 2), true)}, they get it.</p>{wrong}</Now>;
  } else if (state.key === 'done') {
    now = <Now tone="done" tag="Finished" when={place.hours ? `${place.hours} ${place.hours === 1 ? 'hour' : 'hours'}` : undefined} title={`${short} has the certificate`} actions={<a className="gp-btn mint" href={`/verify/${place.certificate!.code}`} target="_blank" rel="noreferrer">See the certificate</a>}>{work?.feedback && <p className="gp-long">You said: “{work.feedback}”</p>}</Now>;
  } else if (state.key === 'changes') {
    now = <Now tone="them" tag={`${short}’s turn`} when={state.due ? `Due ${sayDay(state.due)}` : undefined} title={`${short} is making your changes`}><Asked text={work?.feedback} /></Now>;
  } else {
    const link = view.can === 'open' || view.can === 'late' ? <><Link className="gp-btn" to="?do=date">Give a new date</Link>{view.can === 'open' && <Link className="gp-btn light" to="?do=reopen">Open the place</Link>}</> : view.can === 'mark' ? <Link className="gp-btn" to={`${gigPage}/attendance`}>Say who came</Link> : view.can === 'certificate' ? <Link className="gp-btn" to={`${gigPage}/certificates`}>Give certificate</Link> : undefined;
    now = <Now tone={view.look === 'warn' ? 'warn' : 'them'} tag={view.tag} title={view.line} actions={link}>{place.left_note && <p className="gp-long">“{place.left_note}”</p>}</Now>;
  }
  const choices: Choice[] = [
    ...(!['left', 'cancelled', 'done', 'approved'].includes(state.key) ? [{ key: 'reply', label: `${short} isn’t replying`, text: <p>Want us to remind them? {short} gets an email and an alert from Ralvo now, asking them to answer you.</p>, act: { label: `Ask ${short} to reply`, ask: 'reply' as const } }] : []),
    ...(pending ? [{ key: 'work', label: 'The work isn’t right', text: roundsLeft > 0 ? <p>Tell {short} what to change. You can ask {roundsLeft === 2 ? 'twice' : 'once more'}.</p> : <p>You’ve asked for changes twice. Tell us what’s wrong and we’ll look at the work.</p>, act: roundsLeft > 0 ? { label: 'Ask for changes', to: '?do=changes' } : undefined }] : []),
    ...(skilled && ['late', 'work', 'changes'].includes(state.key) ? [{ key: 'late', label: 'They need a new date', act: { label: 'Give a new date', to: '?do=date' }, text: <p>Pick a day, and {short} gets it straight away.</p> }] : []),
    ...(!skilled && view.can === 'mark' ? [{ key: 'came', label: 'They didn’t come', act: { label: 'Say who came', to: `${gigPage}/attendance` }, text: <p>Mark who came and who didn’t. Certificates only go to people who came.</p> }] : []),
  ];
  const older = pending || work?.status === 'rejected' ? versions.slice(pending ? 1 : 0) : versions;

  return (
    <div className="gp">
      <Back to={gigPage}>All volunteers</Back>
      <header className="gp-head" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Face name={name} picture={place.person?.avatar_url} />
        <div style={{ minWidth: 0 }}><h1 style={{ fontSize: 28 }}>{name}</h1><p style={{ marginTop: 2 }}>{gig.title}</p></div>
      </header>
      <div className="gp-grid">
        <div className="gp-col">
          {now}
          {pending && (
            <section className="gp-card o3">
              <h2>What {short} sent{versions.length > 1 ? `, version ${versions[0].version}` : ''}</h2>
              <Files files={work.file_urls} link={work.drive_link} preview />
              {work.content && <p className="gp-long">{work.content}</p>}
              {(!!work.file_urls?.length || work.drive_link) && <button type="button" className="gp-link" style={{ justifySelf: 'start', paddingLeft: 0 }} disabled={busy} onClick={() => void run(() => callRule('cant_open', { submission: work.id }), `We’ve asked ${short} to send it again`, here)}>I can’t open this</button>}
              {!!work.drive_link && <p className="gp-soft" style={{ fontSize: 14.5 }}>The link opens a page outside Ralvo. Don’t type a password there.</p>}
              {wrong}
            </section>
          )}
          {pending && gig.done_when?.length > 0 && (
            <section className="gp-card o4"><h2>You asked for</h2><ul className="gp-checks">{gig.done_when.map((one) => <li key={one}><label><input type="checkbox" />{one}</label></li>)}</ul></section>
          )}
          {older.length > 0 && (
            <section className="gp-card o4">
              {pending ? <details><summary>Earlier versions ({older.length})</summary><div className="gp-stack" style={{ paddingTop: 8 }}><Versions versions={older} mine={false} /></div></details> : <><h2>What {short} sent</h2><Versions versions={older} mine={false} /></>}
            </section>
          )}
          {user && <div className="o8"><HelpBox key={hash} person={user.id} application={place.id} them={short} page="A volunteer’s work" choices={choices} asked={questions ?? []} open={hash === '#help'} onSent={() => void reloadHelp()} /></div>}
        </div>
        <aside className="gp-col">
          {!['left', 'cancelled'].includes(state.key) && <Steps state={state} skilled={skilled} org />}
          <GigChat me={user!.id} them={place.volunteer_id} name={short} gigId={gig.id} />
          <section className="gp-card o6"><div className="gp-menu"><Link to={profile}>See {short}’s profile</Link>{skilled && ['work', 'changes'].includes(state.key) && !place.more_time_asked_at && <Link to="?do=date">Give {short} another date</Link>}</div></section>
        </aside>
      </div>
    </div>
  );
};

export default VolunteerWork;
