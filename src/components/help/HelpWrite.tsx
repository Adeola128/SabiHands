import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, X } from 'lucide-react';
import { useDraft } from '../../lib/draft';
import { addHelpPicture, askForHelp } from '../../lib/help';

interface Props { person: string; kind: 'question' | 'broken' | 'unsafe'; page: string; application?: string | null; about?: string; first?: string; onSent?: () => void }
interface Picture { path: string; name: string; show: string }

/** The one form for writing to Ralvo. What people type stays on their phone until it is sent. */
const HelpWrite: React.FC<Props> = ({ person, kind, page, application, about, first = '', onSent }) => {
  const [text, setText] = useState(first);
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [state, setState] = useState<'writing' | 'adding' | 'sending' | 'sent'>('writing');
  const [problem, setProblem] = useState('');
  const [made, setMade] = useState('');
  // A safety report is never left behind on a phone someone else may pick up
  const forget = useDraft(kind === 'unsafe' ? null : `help:${person}:${application ?? 'page'}:${kind}`, state !== 'sent' && text.trim() && text !== first ? text : null, setText);

  const add = async (file?: File) => {
    if (!file) return;
    setState('adding');
    setProblem('');
    try {
      const path = await addHelpPicture(person, file);
      setPictures((all) => [...all, { path, name: file.name, show: URL.createObjectURL(file) }]);
    } catch (error) {
      setProblem((error as Error).message);
    }
    setState('writing');
  };
  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (state !== 'writing' || !text.trim()) return;
    setState('sending');
    setProblem('');
    try {
      const words = text.trim();
      setMade(await askForHelp({ kind, words: about && kind === 'question' ? `${about}\n\n${words}` : words, application, page, files: pictures.map((one) => one.path) }));
      setState('sent');
      forget();
      onSent?.();
    } catch (error) {
      setProblem((error as Error).message);
      setState('writing');
    }
  };

  if (state === 'sent') {
    return (
      <div className="hb-sent" role="status">
        <strong>We’ve got it</strong>
        <p>A person at Ralvo will read it. The answer comes here in Help, and we’ll email you when it’s ready.</p>
        <Link className="hb-btn navy" to={`/dashboard/help/${made}`}>See your question</Link>
      </div>
    );
  }
  return (
    <form className="hb-form" onSubmit={send}>
      <label htmlFor={`write-${kind}`}>What happened?</label>
      <textarea id={`write-${kind}`} rows={5} maxLength={3500} value={text} onChange={(event) => setText(event.target.value)} />
      {pictures.length > 0 && (
        <ul className="hb-pics">{pictures.map((one) => <li key={one.path}><img src={one.show} alt={one.name} /><button type="button" aria-label={`Remove ${one.name}`} onClick={() => setPictures((all) => all.filter((other) => other !== one))}><X size={17} strokeWidth={2.8} aria-hidden="true" /></button></li>)}</ul>
      )}
      <p className="hb-soft">Only the Ralvo team reads this.{application ? ' We’ll see which gig it’s about.' : ''}{kind === 'broken' ? ' We’ll also see what broke, and what kind of phone or computer you use.' : ''}</p>
      {problem && <p className="hb-wrong" role="alert">{problem}</p>}
      <div className="hb-acts">
        <button className="hb-btn mint" disabled={!text.trim() || state !== 'writing'}>{state === 'sending' ? 'Sending' : 'Send'}</button>
        {pictures.length < 4 && <label className="hb-btn light"><ImagePlus size={19} aria-hidden="true" />{state === 'adding' ? 'Adding it' : 'Add a picture'}<input type="file" accept="image/*" disabled={state !== 'writing'} onChange={(event) => { void add(event.target.files?.[0]); event.target.value = ''; }} /></label>}
      </div>
    </form>
  );
};

export default HelpWrite;
