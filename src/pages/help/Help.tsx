import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ORGANISATION_HELP, VOLUNTEER_HELP, findAnswers } from '../../lib/answers';
import { isAsk, titleOf, useMyHelp } from '../../lib/help';
import type { Question } from '../../lib/help';
import { gigClock } from '../../lib/gigs';
import { sayDay } from '../../lib/place';
import { supabase } from '../../lib/supabase';
import HelpWrite from '../../components/help/HelpWrite';
import { img } from '../../redesign/helpers';
import '../../components/help/help.css';

interface Open { id: string; title: string; line: string; to: string }

/** The gigs someone may need help with right now, soonest first */
const loadOpen = async (person: string, organisation: boolean): Promise<Open[]> => {
  if (!organisation) {
    const { data } = await supabase.from('applications').select('id, status, gigs!inner (title, date_start, cancelled_at, organizations (name))').eq('volunteer_id', person).in('status', ['accepted', 'pending']).order('applied_at', { ascending: false }).limit(12).setHeader('x-extra', '1');
    return (data ?? []).filter((one: any) => !one.gigs.cancelled_at).slice(0, 3).map((one: any) => ({
      id: one.id, title: one.gigs.title, to: one.status === 'accepted' ? `/dashboard/volunteer/my-gigs/${one.id}#help` : '/dashboard/volunteer/applications',
      line: `${one.gigs.organizations?.name ?? 'Organisation'}, ${one.status === 'pending' ? 'waiting for an answer' : one.gigs.date_start ? sayDay(one.gigs.date_start) : 'no date yet'}`,
    }));
  }
  const { data } = await supabase.from('applications').select('id, gig_id, gigs!inner (title, cancelled_at, organizations!inner (user_id)), volunteer_profiles (full_name)').eq('gigs.organizations.user_id', person).eq('status', 'accepted').order('decided_at', { ascending: false }).limit(12).setHeader('x-extra', '1');
  return (data ?? []).filter((one: any) => !one.gigs.cancelled_at).slice(0, 3).map((one: any) => ({ id: one.id, title: [one.volunteer_profiles].flat()[0]?.full_name ?? 'Volunteer', line: one.gigs.title, to: `/dashboard/org/gigs/${one.gig_id}/volunteers/${one.id}#help` }));
};

const lineOf = (one: Question) => (isAsk(one) ? `Sent on ${sayDay(one.created_at)}` : one.closed ? 'Closed' : one.replies.length && one.replies[one.replies.length - 1].from_ralvo ? 'We answered' : `Ralvo has it since ${sayDay(one.last_at)}, ${gigClock(one.last_at)}`);

const Help: React.FC = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const organisation = user?.user_metadata?.role === 'organization';
  const { list, failed, reload } = useMyHelp(user?.id);
  const [open, setOpen] = useState<Open[]>([]);
  const [typed, setTyped] = useState(params.get('q') ?? '');
  const [all, setAll] = useState(false);
  const writing = params.get('write') as 'question' | 'broken' | 'unsafe' | null;
  const form = useRef<HTMLElement>(null);
  const answers = useMemo(() => findAnswers(typed, organisation ? ORGANISATION_HELP : VOLUNTEER_HELP), [typed, organisation]);
  useEffect(() => { document.title = 'Help | Ralvo'; }, []);
  useEffect(() => { if (user) void loadOpen(user.id, organisation).then(setOpen, () => {}); }, [user, organisation]);
  useEffect(() => {
    if (!writing) return;
    form.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    form.current?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true });
  }, [writing]);
  if (!user) return null;
  const write = (kind: 'question' | 'unsafe') => setParams({ write: kind }, { replace: true });
  const mine = list ?? [];
  const shown = all ? mine : mine.slice(0, 4);

  return (
    <div className="hp">
      <section className="hp-top">
        <div>
          <h1>What’s going on?</h1>
          <form role="search" onSubmit={(event) => { event.preventDefault(); document.getElementById('answers')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}>
            <label htmlFor="find-help">Type it the way you’d say it.</label>
            <div className="hp-find"><input id="find-help" type="search" autoComplete="off" value={typed} placeholder={organisation ? 'A volunteer isn’t replying' : 'My certificate isn’t there'} onChange={(event) => setTyped(event.target.value)} /><button className="hb-btn">Search</button></div>
          </form>
        </div>
        <div className="hp-photo"><img src={img('laptop')} alt="Two women laughing at a laptop outside" /></div>
      </section>

      <div className="hp-grid">
        <div>
          {writing && (
            <section className="hp-card" ref={form} style={{ order: -3 }}>
              <h2 style={{ marginBottom: 14 }}>{writing === 'unsafe' ? 'Tell Ralvo in private' : 'Write to Ralvo'}</h2>
              <HelpWrite key={writing} person={user.id} kind={writing === 'unsafe' || writing === 'broken' ? writing : 'question'} page={params.get('on')?.slice(0, 60) || 'Help'} first={writing === 'question' ? typed : ''} onSent={() => void reload()} />
            </section>
          )}
          <section className="hp-card" id="answers">
            <h2 aria-live="polite">{typed.trim() ? (answers.length ? 'This might help' : 'We haven’t written that one yet') : 'People often ask'}</h2>
            {answers.length ? <div className="hp-qa">{answers.map(([ask, say], i) => <details key={ask} open={i === 0}><summary>{ask}</summary><p>{say}</p></details>)}</div>
              : <p style={{ marginTop: 8 }}>Send it to us and a person will answer.</p>}
          </section>
          {!writing && <section className="hp-card navy"><div><h2>Rather ask a person?</h2><p>Write it once. The answer comes here, and we’ll email you when it’s ready.</p></div><button type="button" className="hb-btn mint" onClick={() => write('question')}>Write to Ralvo</button></section>}
        </div>
        <div>
          {(mine.length > 0 || failed) && (
            <section className="hp-card hp-mine">
              <h2>Your questions</h2>
              {failed && !list ? <p style={{ marginTop: 8 }}>We couldn’t open them. <button type="button" className="hb-text" onClick={() => void reload()}>Try again</button></p> : (
                <ul className="hp-list">{shown.map((one) => <li key={one.id}><Link to={`/dashboard/help/${one.id}`}><span><strong>{titleOf(one)}</strong>{one.fresh ? <em className="hp-new">New answer</em> : <small>{lineOf(one)}</small>}</span><ChevronRight size={19} strokeWidth={2.4} aria-hidden="true" /></Link></li>)}</ul>
              )}
              {!all && mine.length > 4 && <button type="button" className="hb-text" onClick={() => setAll(true)}>See all {mine.length}</button>}
            </section>
          )}
          {open.length > 0 && (
            <section className="hp-card hp-gigs">
              <h2>{organisation ? 'Help with a volunteer' : 'Help with a gig'}</h2>
              <ul className="hp-list">{open.map((one) => <li key={one.id}><Link to={one.to}><span><strong>{one.title}</strong><small>{one.line}</small></span><ChevronRight size={19} strokeWidth={2.4} aria-hidden="true" /></Link></li>)}</ul>
            </section>
          )}
          <section className="hp-card red">
            <h2>Did something feel unsafe?</h2>
            <p>In danger now? Call <a href="tel:112">112</a>. It’s free. Then tell us in private.</p>
            <button type="button" className="hb-btn" onClick={() => write('unsafe')}>Tell Ralvo in private</button>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Help;
