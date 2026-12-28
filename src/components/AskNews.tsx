import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import './AskNews.css';

type Said = 'yes' | 'no' | '';

/** Asked once on Home. Nobody gets news without saying yes, and an answer means it never comes back. */
const AskNews: React.FC<{ email?: string }> = ({ email }) => {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState<Said>('');
  const [said, setSaid] = useState<Said>('');
  const [problem, setProblem] = useState('');
  const heard = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let old = false;
    // If we can't tell whether they answered, we don't ask
    void supabase.rpc('email_choices', { link: null }).then(({ data }) => { if (!old && data?.asked === false) setAsk(true); });
    return () => { old = true; };
  }, []);
  useEffect(() => { if (said) heard.current?.focus({ preventScroll: true }); }, [said]);

  if (!ask) return null;

  const answer = async (yes: boolean) => {
    if (busy) return;
    setProblem('');
    setBusy(yes ? 'yes' : 'no');
    const { error } = await supabase.rpc('answer_news', { yes });
    setBusy('');
    if (error) return setProblem('That didn’t save. Check your network and tap again.');
    setSaid(yes ? 'yes' : 'no');
  };

  return (
    <section className={`ask-news ${said}`} aria-label="Ralvo news">
      <div className="ask-words">
        <h2 ref={heard} tabIndex={-1} style={{ outline: 'none' }}>{said === 'yes' ? 'You’re on the list' : said === 'no' ? 'No problem' : 'Want Ralvo news by email?'}</h2>
        {said ? (
          <p role="status">{said === 'yes' ? <>We’ll write to <strong>{email || 'you'}</strong> about once a month. </> : 'We won’t ask again. '}You can change this any time in <Link to="/emails">your email choices</Link>.</p>
        ) : (
          <>
            <p>New organisations, what’s new on Ralvo, and stories from volunteers. About once a month, and you can stop any time.</p>
            <div className="ask-go">
              <button type="button" className="ask-yes" disabled={!!busy} onClick={() => void answer(true)}>{busy === 'yes' ? 'Saving' : 'Yes, email me'}</button>
              <button type="button" className="ask-no" disabled={!!busy} onClick={() => void answer(false)}>{busy === 'no' ? 'Saving' : 'No, thanks'}</button>
            </div>
            {problem && <p className="ask-problem" role="alert">{problem}</p>}
          </>
        )}
      </div>
      <div className="ask-door" aria-hidden="true">
        <svg viewBox="0 0 128 88" fill="none">
          <rect width="128" height="88" rx="12" fill="#fff" />
          <path d="M8 12l50 38a10 10 0 0 0 12 0l50-38" stroke="#0b1238" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          {said === 'yes' ? <><circle cx="112" cy="76" r="19" fill="#2bffa0" stroke="#d5f9e8" strokeWidth="5" /><path d="M104 76l6 6 11-12" stroke="#0b1238" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></> : !said && <circle cx="112" cy="8" r="13" fill="#2bffa0" stroke="#d5f9e8" strokeWidth="5" />}
        </svg>
      </div>
    </section>
  );
};

export default AskNews;
