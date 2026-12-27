import React, { useCallback, useEffect, useState } from 'react';
import { plain } from '../../lib/plain';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Check, ChevronRight } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import ShareGigButton from '../../components/ShareGigButton';
import ConfirmModal from '../../components/ConfirmModal';
import { gigClock, isOver, isRemoteGig } from '../../lib/gigs';
import { PLACE_FIELDS, callRule, needsWork, orgView, sayDay, toPlace } from '../../lib/place';
import type { OrgGroup, OrgView, Place } from '../../lib/place';
import { Back, Face, Files } from '../../components/gig/parts';
import Wrong from '../../components/help/Wrong';
import { MoreDates } from '../../components/gig/MoreDates';
import { sendTo } from '../../components/gig/GigChat';

const GROUPS: [OrgGroup, string][] = [['needs', 'Needs you'], ['working', 'Working on it'], ['finished', 'Finished']];

const OrgGigDetail: React.FC = () => {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const doing = params.get('do');
  const [gig, setGig] = useState<any>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'none'>('loading');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState<unknown>(null);
  const [text, setText] = useState('');
  const [closing, setClosing] = useState(false);
  const here = `/dashboard/org/gigs/${id}`;

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data: found }, { data: rows }] = await Promise.all([
      supabase.from('gigs').select('*, organizations(name, user_id, verification_status)').eq('id', id).maybeSingle(),
      supabase.from('applications').select(PLACE_FIELDS).eq('gig_id', id).order('applied_at'),
    ]);
    if (!found) return setStatus('none');
    setGig(found);
    setPlaces((rows ?? []).map(toPlace));
    setStatus('ready');
  }, [id, user]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { window.scrollTo(0, 0); setProblem(null); setText(''); }, [doing]);

  if (status === 'loading') return <LoadingScreen message="Opening your gig" fullScreen={false} />;
  if (status === 'none') return <div className="gp narrow"><header className="gp-head"><h1>We couldn’t find that gig</h1></header><Link className="gp-btn" to="/dashboard/org/gigs">See your gigs</Link></div>;

  const run = async (key: string, work: () => Promise<unknown>, words: string) => {
    if (busy) return false;
    setBusy(key);
    setProblem(null);
    try {
      await work();
      await load();
      toast.success(words);
      setBusy('');
      return true;
    } catch (error) {
      setProblem(error);
      toast.error(plain(error));
      setBusy('');
      return false;
    }
  };

  const skilled = needsWork(gig);
  const ended = isOver(gig);
  const live = gig.status === 'published' && !ended;
  const cancelled = !!gig.cancelled_at;
  const accepted = places.filter((one) => one.status === 'accepted');
  const waiting = places.filter((one) => one.status === 'pending');
  const people = places.filter((one) => one.status === 'accepted' || one.certificate || one.left_why || one.work).map((place) => ({ place, view: orgView(place) }));
  const open = accepted.filter((one) => !one.certificate);
  const placesLine = gig.volunteers_needed ? (accepted.length > gig.volunteers_needed ? `${accepted.length} people for ${gig.volunteers_needed} places` : `${accepted.length} of ${gig.volunteers_needed} places filled`) : `${accepted.length} ${accepted.length === 1 ? 'volunteer' : 'volunteers'}`;
  const stateLine = cancelled ? 'Cancelled' : gig.status === 'rejected' ? 'Taken down by Ralvo' : gig.status === 'draft' ? 'Draft, not posted yet' : live ? 'Open to new people' : ended ? 'Ended' : 'Closed to new people';
  const canCancel = !cancelled && gig.status !== 'draft' && gig.status !== 'rejected' && (open.length > 0 || waiting.length > 0 || live);

  if (doing === 'cancel' && canCancel) {
    return (
      <div className="gp narrow">
        <Back to={here}>Back to the gig</Back>
        <header className="gp-head"><h1>Cancel this gig?</h1><p>{open.length ? `${open.length} ${open.length === 1 ? 'volunteer is' : 'volunteers are'} counting on it. ` : ''}Everyone gets your reason by email. You can’t undo this.</p></header>
        <form className="gp-stack" onSubmit={async (e) => { e.preventDefault(); if (await run('cancel', () => callRule('cancel_gig', { gig: id, why: text }), 'Cancelled. We’ve told everyone.')) navigate(here, { replace: true }); }}>
          <section className="gp-card"><label className="gp-field"><span>Why?</span><textarea rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Our hall was flooded, so the club stops until March." /></label></section>
          {skilled && <p className="gp-note">If someone already sent their work, please still check it. They earned their certificate.</p>}
          <Wrong error={problem} page="Cancel a gig" />
          <button className="gp-btn wide" disabled={!!busy || text.trim().length < 5}>{busy ? 'Cancelling' : 'Cancel this gig'}</button>
          <Link className="gp-btn light wide" to={here}>Keep it</Link>
        </form>
      </div>
    );
  }
  if (doing === 'message' && open.length) {
    return (
      <div className="gp narrow">
        <Back to={here}>Back to the gig</Back>
        <header className="gp-head"><h1>{open.length === 1 ? `Message ${open[0].person?.full_name ?? 'your volunteer'}` : `Message all ${open.length} volunteers`}</h1><p>Each person gets it in their own chat with you.</p></header>
        <form className="gp-stack" onSubmit={async (e) => {
          e.preventDefault();
          const missed: string[] = [];
          if (await run('message', async () => {
            for (const one of open) await sendTo(user!.id, one.volunteer_id, id, text.trim()).catch(() => missed.push(one.person?.full_name ?? 'one volunteer'));
            if (missed.length) throw new Error(`It didn’t reach ${missed.join(', ')}. Message them one by one.`);
          }, 'Sent')) navigate(here, { replace: true });
        }}>
          <section className="gp-card"><label className="gp-field"><span>Your message</span><textarea rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label></section>
          <Wrong error={problem} page="Message volunteers" />
          <button className="gp-btn wide" disabled={!!busy || !text.trim()}>{busy ? 'Sending' : 'Send'}</button>
        </form>
      </div>
    );
  }

  const actions = (place: Place, view: OrgView) => {
    const to = `${here}/volunteers/${place.id}`;
    const answer = (yes: boolean) => void run(place.id, () => callRule('answer_more_time', { application: place.id, yes }), yes ? 'They have the new date' : 'The first date stays. We’ve told them.');
    switch (view.can) {
      case 'check': return <Link className="gp-btn small" to={to}>Check the work</Link>;
      case 'time': return <><button className="gp-btn small" disabled={!!busy} onClick={() => answer(true)}>Give the time</button><button className="gp-btn small light" disabled={!!busy} onClick={() => answer(false)}>Say no</button></>;
      case 'open': return <><Link className="gp-btn small" to={`${to}?do=date`}>Give a new date</Link><Link className="gp-btn small light" to={`${to}?do=reopen`}>Open the place</Link></>;
      case 'mark': return <Link className="gp-btn small" to={`${here}/attendance`}>Say who came</Link>;
      case 'certificate': return <Link className="gp-btn small" to={`${here}/certificates`}>Give certificate</Link>;
      default: return <Link className="gp-btn small light" to={to}>Open</Link>;
    }
  };

  return (
    <div className="gp">
      <Back to="/dashboard/org/gigs">Your gigs</Back>
      <header className="gp-head"><h1>{gig.title}</h1><p>{placesLine}. {stateLine}.</p></header>
      <div className="gp-grid">
        <div className="gp-col">
          {gig.status === 'draft' && <section className="gp-now you o1"><div><h2 style={{ marginTop: 0 }}>This is still a draft</h2><div className="gp-now-text"><p>Nobody can see it yet.</p></div></div><div className="gp-now-act"><Link className="gp-btn" to={`/dashboard/org/gigs/new?draft=${id}`}>Finish it</Link></div></section>}
          {gig.status === 'rejected' && <section className="gp-now warn solo o1"><div><h2 style={{ marginTop: 0 }}>Ralvo took this gig down</h2><div className="gp-now-text">{gig.rejection_reason && <p>{gig.rejection_reason}</p>}<p>Write to hello@ralvo.com.ng if you think that’s wrong.</p></div></div></section>}
          {cancelled && <section className="gp-now warn solo o1"><div><h2 style={{ marginTop: 0 }}>You cancelled this gig on {sayDay(gig.cancelled_at, true)}</h2><div className="gp-now-text"><p className="gp-long">“{gig.cancel_reason}”</p></div></div></section>}
          {waiting.length > 0 && !cancelled && (
            <section className="gp-now you o1"><div><h2 style={{ marginTop: 0 }}>{waiting.length} {waiting.length === 1 ? 'person is' : 'people are'} waiting for your answer</h2><div className="gp-now-text"><p>{waiting.slice(0, 3).map((one) => one.person?.full_name).filter(Boolean).join(', ')}{waiting.length > 3 ? ` and ${waiting.length - 3} more` : ''} applied.</p></div></div><div className="gp-now-act"><Link className="gp-btn" to={`${here}/applicants`}>Read applications</Link></div></section>
          )}
          {GROUPS.map(([group, title], order) => {
            const mine = people.filter((one) => one.view.group === group);
            if (!mine.length) return null;
            return (
              <section className={`gp-stack o${order + 2}`} key={group} aria-label={title}>
                <div className="gp-group"><h2>{title}</h2><span>{mine.length}</span></div>
                {mine.map(({ place, view }) => (
                  <article className="gp-row" key={place.id}>
                    <Face name={place.person?.full_name} picture={place.person?.avatar_url} />
                    <div><h3><Link to={`${here}/volunteers/${place.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{place.person?.full_name ?? 'Volunteer'}</Link></h3><p>{view.line}</p></div>
                    <span className={`gp-chip ${view.look}`}>{view.tag}</span>
                    <div className="gp-row-act" style={{ gridColumn: '1 / -1' }}>{actions(place, view)}</div>
                  </article>
                ))}
              </section>
            );
          })}
          {!people.length && !waiting.length && gig.status !== 'draft' && (
            <section className="gp-card o2"><h2>No one yet</h2><p className="gp-soft">{live ? 'Share the gig so more people see it. We’ll tell you when someone applies.' : 'Nobody joined this gig.'}</p>{live && <div><ShareGigButton gigId={gig.id} title={gig.title} buttonText="Share this gig" /></div>}</section>
          )}
          <section className="gp-card o6">
            <h2>What you asked for</h2>
            <p className="gp-long">{gig.description}</p>
            {gig.done_when?.length > 0 && <><h3>It’s done when</h3><ul className="gp-checks">{gig.done_when.map((one: string) => <li key={one}><Check size={19} strokeWidth={3} aria-hidden="true" />{one}</li>)}</ul></>}
            <Files files={gig.brief_files} />
          </section>
        </div>
        <aside className="gp-col">
          <section className="gp-card o5">
            <h2>This gig</h2>
            <dl className="gp-facts">
              <div><dt>{skilled ? 'Work due' : 'When'}</dt><dd>{gig.date_start ? `${sayDay(gig.date_start)}${skilled ? '' : `, ${gigClock(gig.date_start)}`}` : 'To agree'}</dd></div>
              <div><dt>Where</dt><dd>{isRemoteGig(gig) ? 'Remote' : gig.location || 'To agree'}</dd></div>
              <div><dt>Applied</dt><dd>{places.length}</dd></div>
            </dl>
            <div className="gp-menu">
              {places.length > 0 && <Link to={`${here}/applicants`}>All applications<ChevronRight size={18} aria-hidden="true" /></Link>}
              {open.length > 0 && !cancelled && <Link to="?do=message">{open.length === 1 ? 'Message your volunteer' : `Message all ${open.length} volunteers`}<ChevronRight size={18} aria-hidden="true" /></Link>}
              {!skilled && accepted.length > 0 && !cancelled && <Link to={`${here}/attendance`}>Say who came<ChevronRight size={18} aria-hidden="true" /></Link>}
              {accepted.some((one) => one.attended) && <Link to={`${here}/certificates`}>Certificates<ChevronRight size={18} aria-hidden="true" /></Link>}
              {!cancelled && gig.status !== 'rejected' && gig.status !== 'draft' && <Link to={`${here}/edit`}>Edit the gig and files<ChevronRight size={18} aria-hidden="true" /></Link>}
              {live && <button type="button" onClick={() => setClosing(true)}>Stop new applications<ChevronRight size={18} aria-hidden="true" /></button>}
              {gig.status === 'closed' && !cancelled && !ended && gig.organizations?.verification_status === 'verified' && <button type="button" disabled={!!busy} onClick={() => void run('open', async () => { const { error } = await supabase.from('gigs').update({ status: 'published' }).eq('id', id); if (error) throw new Error('That didn’t work. Try again.'); }, 'Open to new people again')}>Open it to more people<ChevronRight size={18} aria-hidden="true" /></button>}
              {gig.status !== 'draft' && gig.status !== 'rejected' && <Link to={`/dashboard/org/gigs/new?again=${id}`}>Post it again<ChevronRight size={18} aria-hidden="true" /></Link>}
              {canCancel && <Link className="danger" to="?do=cancel">Cancel this gig<ChevronRight size={18} aria-hidden="true" /></Link>}
            </div>
            {live && <ShareGigButton gigId={gig.id} title={gig.title} buttonText="Share this gig" />}
            <MoreDates gig={gig} to={(one) => `/dashboard/org/gigs/${one.id}`} />
          </section>
        </aside>
      </div>
      <ConfirmModal
        isOpen={closing}
        title="Stop new applications?"
        message="Nobody new can apply. People you already accepted carry on as before."
        confirmText="Stop applications"
        isProcessing={busy === 'close'}
        onCancel={() => setClosing(false)}
        onConfirm={async () => { await run('close', async () => { const { error } = await supabase.from('gigs').update({ status: 'closed' }).eq('id', id); if (error) throw new Error('That didn’t work. Try again.'); }, 'Closed to new people'); setClosing(false); }}
      />
    </div>
  );
};

export default OrgGigDetail;
