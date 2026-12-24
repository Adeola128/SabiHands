import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import '../redesign/gigpage.css';

interface Choices { tips: boolean; gigs: boolean; news: boolean; organisation: boolean }
type Kind = 'tips' | 'gigs' | 'news';
type Answer = 'ready' | 'near' | 'unsure' | 'later';

const ABOUT: Record<Kind, [string, string]> = {
  tips: ['Reminders and check-ins', 'When something is waiting for you or not finished'],
  gigs: ['New gigs', 'When a gig opens, and a list on Mondays'],
  news: ['Ralvo news', 'What’s new, about once a month'],
};
const REPLY: Record<Answer, { title: string; words: string; to: string; label: string }> = {
  ready: { title: 'Good. Let’s find one.', words: 'Pick any gig that’s open and apply. It takes about two minutes.', to: '/dashboard/volunteer/gigs', label: 'See open gigs' },
  near: { title: 'Thanks. That helps us.', words: 'We’ll look for organisations in more places. For now, some gigs can be done from home.', to: '/dashboard/volunteer/gigs?place=remote', label: 'See gigs from home' },
  unsure: { title: 'Here’s how it goes.', words: '', to: '/dashboard/volunteer/gigs', label: 'Pick a gig' },
  later: { title: 'No problem.', words: 'We won’t check in for two months. New gigs will still be here when you’re ready.', to: '/', label: 'Go to Ralvo' },
};

/** Where links in our emails lead: answer a check-in, stop an email, or choose what to get. Works without signing in. */
const EmailChoices: React.FC = () => {
  const [params] = useSearchParams();
  const { user, loading: signingIn } = useAuth();
  const link = params.get('t');
  const said = params.get('a') as Answer | null;
  const reply = said ? REPLY[said] : undefined;
  const [stopping, setStopping] = useState<Kind | null>(ABOUT[params.get('stop') as Kind] ? (params.get('stop') as Kind) : null);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'bad' | 'failed'>('loading');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const answered = useRef(false);

  const load = useCallback(async () => {
    setState('loading');
    const { data, error } = await supabase.rpc('email_choices', { link });
    if (error) return setState(error.code === '22P02' ? 'bad' : 'failed');
    if (!data) return setState('bad');
    setChoices(data as Choices);
    setState('ready');
  }, [link]);
  useEffect(() => {
    if (!link && signingIn) return;
    if (link && reply && !answered.current) {
      answered.current = true;
      void supabase.rpc('answer_check_in', { link, said }).then(() => load());
    } else if (!answered.current || !reply) void load();
  }, [link, reply, said, load, signingIn, user?.id]);

  const save = async (next: Choices, words: string) => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    setNote('');
    const { error } = await supabase.rpc('save_email_choices', { link, want_tips: next.tips, want_gigs: next.gigs, want_news: next.news });
    setBusy(false);
    if (error) return setProblem(error.code === 'P0001' ? error.message : 'That didn’t save. Check your network and try again.');
    setChoices(next);
    setNote(words);
    setStopping(null);
  };

  const shown = (Object.keys(ABOUT) as Kind[]).filter((kind) => kind !== 'gigs' || !choices?.organisation);
  return (
    <main style={{ padding: '56px 20px 96px', background: '#F1FAF5', minHeight: '60vh', '--display': 'Archivo, Arial, sans-serif', '--sans': 'Archivo, Arial, sans-serif' } as React.CSSProperties}>
      <Helmet><title>Your emails | Ralvo</title><meta name="robots" content="noindex" /></Helmet>
      <div className="gp narrow">
        {reply && (
          <section className="gp-now you solo" style={{ marginBottom: 28 }}>
            <div>
              <h1 style={{ font: '850 32px/1.12 var(--display)', fontStretch: '116%', letterSpacing: '-0.02em' }}>{reply.title}</h1>
              <div className="gp-now-text">
                {said === 'unsure' ? <ol><li>Pick a gig and say why you’d like to help. Two lines are enough.</li><li>The organisation answers. If it’s a yes, you say you’re still free.</li><li>You do it, they confirm it, and you get a certificate.</li></ol> : <p>{reply.words}</p>}
              </div>
              <div style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', gap: 10 }}><Link className="gp-btn" to={reply.to}>{reply.label}</Link>{said === 'unsure' && <Link className="gp-btn light" to="/contact">Ask us a question</Link>}</div>
            </div>
          </section>
        )}
        {state === 'loading' && <p role="status">Opening your choices</p>}
        {state === 'failed' && <div className="gp-stack"><p className="gp-error" role="alert">We couldn’t open your choices. Check your network and try again.</p><button className="gp-btn" onClick={() => void load()}>Try again</button></div>}
        {state === 'bad' && <div className="gp-stack"><header className="gp-head"><h1>{link ? 'This link doesn’t work any more' : 'Choose what we email you'}</h1><p>Sign in, then open Settings to change it.</p></header><Link className="gp-btn" to="/login">Sign in</Link></div>}
        {state === 'ready' && choices && (stopping ? (
          <div className="gp-stack">
            <header className="gp-head"><h1>Stop {ABOUT[stopping][0].toLowerCase()}?</h1><p>You’ll still get emails about gigs you’ve joined, like dates and answers.</p></header>
            {problem && <p className="gp-error" role="alert">{problem}</p>}
            <button className="gp-btn wide" disabled={busy} onClick={() => void save({ ...choices, [stopping]: false }, 'Done. You won’t get those any more.')}>{busy ? 'Stopping' : 'Yes, stop them'}</button>
            <button className="gp-btn light wide" onClick={() => setStopping(null)}>See all my choices</button>
          </div>
        ) : (
          <div className="gp-stack">
            {reply ? <h2 style={{ font: '800 22px/1.25 var(--display)' }}>What should we email you?</h2> : <header className="gp-head" style={{ paddingBottom: 4 }}><h1>What should we email you?</h1><p>Emails about gigs you’ve joined always come, so you don’t miss a date.</p></header>}
            <section className="gp-card">
              <div className="gp-reasons">
                {shown.map((kind) => <label key={kind}><input type="checkbox" checked={choices[kind]} onChange={(e) => { setNote(''); setChoices({ ...choices, [kind]: e.target.checked }); }} /><span>{ABOUT[kind][0]}<br /><span className="gp-soft" style={{ fontWeight: 500 }}>{ABOUT[kind][1]}</span></span></label>)}
              </div>
              {problem && <p className="gp-error" role="alert">{problem}</p>}
              <button className="gp-btn" disabled={busy} onClick={() => void save(choices, 'Saved.')}>{busy ? 'Saving' : 'Save'}</button>
              <p role="status" style={{ fontWeight: 700, minHeight: note ? undefined : 0 }}>{note}</p>
            </section>
          </div>
        ))}
      </div>
    </main>
  );
};

export default EmailChoices;
