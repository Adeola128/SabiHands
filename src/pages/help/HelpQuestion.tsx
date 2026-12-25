import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import { addToHelp, closeHelp, isAsk, seenHelp, titleOf, useHelpPictures, useMyHelp } from '../../lib/help';
import { gigClock } from '../../lib/gigs';
import { sayDay } from '../../lib/place';
import '../../components/help/help.css';

const at = (when: string) => `${sayDay(when)}, ${gigClock(when)}`;

/** One question, and everything said about it */
const HelpQuestion: React.FC = () => {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const { list, failed, reload } = useMyHelp(user?.id);
  const one = list?.find((each) => each.id === id);
  const [more, setMore] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const pictures = useHelpPictures(one?.files ?? []);
  useEffect(() => { document.title = 'Your question | Ralvo'; }, []);
  useEffect(() => { if (one?.fresh) void seenHelp(one.id); }, [one?.fresh, one?.id]);
  // An answer may come while this is open on a locked phone
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [reload]);

  const top = <Link className="hb-back" to="/dashboard/help" style={{ margin: '0 0 4px -5px', textDecoration: 'none' }}><ChevronLeft size={19} strokeWidth={2.6} aria-hidden="true" />Help</Link>;
  if (!one) {
    if (!list && !failed) return <LoadingScreen message="Opening your question" fullScreen={false} />;
    return <div className="hp one">{top}<h1>{failed ? 'We couldn’t open this' : 'This question isn’t here'}</h1><p style={{ margin: '10px 0 18px' }}>{failed ? 'Check your network and try again.' : 'You may be signed in with a different account.'}</p>{failed ? <button className="hb-btn" onClick={() => void reload()}>Try again</button> : <Link className="hb-btn navy" to="/dashboard/help" style={{ color: '#fff' }}>See your questions</Link>}</div>;
  }

  const run = async (work: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    setProblem('');
    try {
      await work();
      await reload();
      setBusy(false);
      return true;
    } catch (error) {
      setProblem((error as Error).message);
      setBusy(false);
      return false;
    }
  };
  const answered = one.replies.length > 0 && one.replies[one.replies.length - 1].from_ralvo;
  const asking = isAsk(one);
  return (
    <div className="hp one">
      {top}
      <h1>{titleOf(one)}</h1>
      {one.gig_title && <p style={{ marginTop: 6 }}>About {one.gig_title}</p>}
      {asking ? (
        <div className="hp-over" style={{ marginTop: 22 }}><p>We sent it on {at(one.created_at)}, in Ralvo and by email. Still nothing after a day? Write to us and we’ll step in.</p><Link className="hb-btn mint" style={{ justifySelf: 'start' }} to="/dashboard/help?write=question">Write to Ralvo</Link></div>
      ) : (
        <>
          <div className="hp-say">
            <div className="mine">{one.message}</div>
            {pictures.length > 0 && <div className="hp-pics" style={{ background: 'none', border: 0, padding: 0 }}>{pictures.map((url, i) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Picture ${i + 1} you added`} /></a>)}</div>}
            <small className="mine">You, {at(one.created_at)}</small>
            {one.replies.map((reply) => <React.Fragment key={reply.id}><div className={reply.from_ralvo ? '' : 'mine'}>{reply.body}</div><small className={reply.from_ralvo ? '' : 'mine'}>{reply.from_ralvo ? 'Ralvo' : 'You'}, {at(reply.created_at)}</small></React.Fragment>)}
          </div>
          {problem && <p className="hb-wrong" role="alert" style={{ marginTop: 12 }}>{problem}</p>}
          {one.closed && !more ? (
            <section className="hp-over good" role="status"><h2>This one is closed</h2><p>You can read it here any time.</p><button type="button" className="hb-text" style={{ justifySelf: 'start', padding: 0 }} onClick={() => setMore(true)}>It isn’t sorted</button></section>
          ) : answered && !more ? (
            <section className="hp-over"><h2>Is it sorted?</h2><div className="hb-acts"><button type="button" className="hb-btn navy" disabled={busy} onClick={() => void run(() => closeHelp(one.id))}>Yes, thanks</button><button type="button" className="hb-btn light" onClick={() => setMore(true)}>Not yet</button></div></section>
          ) : (
            <form className="hp-add" onSubmit={(event) => { event.preventDefault(); if (text.trim()) void run(() => addToHelp(one.id, text)).then((ok) => { if (ok) { setText(''); setMore(false); } }); }}>
              <label htmlFor="add-more">{more ? 'What’s still wrong?' : 'Anything to add?'}</label>
              <textarea id="add-more" rows={3} maxLength={3500} value={text} onChange={(event) => setText(event.target.value)} />
              <div className="hb-acts"><button className="hb-btn mint" disabled={!text.trim() || busy}>{busy ? 'Sending' : 'Send'}</button>{!more && <button type="button" className="hb-btn light" disabled={busy} onClick={() => void run(() => closeHelp(one.id))}>It’s sorted now</button>}</div>
            </form>
          )}
        </>
      )}
    </div>
  );
};

export default HelpQuestion;
