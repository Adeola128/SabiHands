import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import { askThem, isAsk } from '../../lib/help';
import type { Question } from '../../lib/help';
import { sayDay } from '../../lib/place';
import HelpWrite from './HelpWrite';
import './help.css';

/** One thing that can go wrong. If there is something to do about it, that comes before writing to anyone. */
export interface Choice { key: string; label: string; kind?: 'question' | 'broken' | 'unsafe'; text?: React.ReactNode; act?: { label: string; to?: string; ask?: 'reply' | 'when' } }
export const ALWAYS: Choice[] = [
  { key: 'broken', label: 'Something on Ralvo isn’t working', kind: 'broken' },
  { key: 'unsafe', label: 'Something felt unsafe', kind: 'unsafe' },
  { key: 'else', label: 'Something else' },
];

interface Props { person: string; application: string; them: string; page: string; choices: Choice[]; asked?: Question[]; open?: boolean; onSent?: () => void; onMove?: () => void }

/** Help inside the page it is about. Nothing floats, and nothing covers what people came to do. */
const HelpBox: React.FC<Props> = ({ person, application, them, page, choices, asked = [], open = false, onSent, onMove }) => {
  const [step, setStep] = useState<'shut' | 'pick' | 'answer' | 'write' | 'done'>(open ? 'pick' : 'shut');
  const [picked, setPicked] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const id = useId();
  const go = (to: typeof step) => { moved.current = true; setProblem(''); setStep(to); onMove?.(); };
  useEffect(() => { if (moved.current) title.current?.focus({ preventScroll: false }); }, [step]);

  const all = [...choices, ...ALWAYS];
  const last = asked.find((one) => isAsk(one) && one.application_id === application);
  const recent = !!last && Date.now() - new Date(last.created_at).getTime() < 86400000;
  const pick = (one: Choice) => { setPicked(one); go(one.act || one.kind === 'unsafe' ? 'answer' : 'write'); };
  const ask = async (about: 'reply' | 'when') => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      await askThem(application, about);
      go('done');
      onSent?.();
    } catch (error) {
      setProblem((error as Error).message);
    }
    setBusy(false);
  };

  const heading = step === 'shut' ? 'Something wrong?' : step === 'pick' ? 'What’s wrong?' : step === 'done' ? `We’ve asked ${them}` : picked?.label;
  return (
    <section className={`hb${step === 'done' ? ' sent' : ''}`} aria-labelledby={id} id="help">
      {(step === 'answer' || step === 'write') && <button type="button" className="hb-back" onClick={() => go(step === 'write' && (picked?.act || picked?.kind === 'unsafe') ? 'answer' : 'pick')}><ChevronLeft size={19} strokeWidth={2.6} aria-hidden="true" />Back</button>}
      <div className="hb-top">
        <h2 id={id} ref={title} tabIndex={-1}>{heading}</h2>
        {step === 'shut' && <button type="button" className="hb-btn light" aria-expanded="false" onClick={() => go('pick')}>Get help</button>}
        {step === 'pick' && <button type="button" className="hb-text" aria-expanded="true" onClick={() => go('shut')}>Close</button>}
      </div>

      {step === 'pick' && (
        <div className="hb-picks">
          {all.map((one) => <button type="button" key={one.key} className={one.kind === 'unsafe' ? 'red' : ''} onClick={() => pick(one)}><span>{one.label}</span><ChevronRight size={19} strokeWidth={2.6} aria-hidden="true" /></button>)}
        </div>
      )}

      {step === 'answer' && picked && (picked.kind === 'unsafe' ? (
        <>
          <div className="hb-danger"><p>In danger now? Get away from there and call 112. The call is free.</p><a className="hb-btn mint" href="tel:112"><Phone size={18} aria-hidden="true" />Call 112</a></div>
          <p>You can tell us in private. {them} won’t see it, and they won’t know you wrote.</p>
          <div className="hb-acts"><button type="button" className="hb-btn mint" onClick={() => go('write')}>Tell Ralvo in private</button></div>
        </>
      ) : (
        <>
          {picked.act?.ask && recent ? <p>We asked {them} on {sayDay(last!.created_at, true)}. Give them a day. If you still hear nothing, write to us and we’ll step in.</p> : <div className="hb-say">{picked.text}</div>}
          {problem && <p className="hb-wrong" role="alert">{problem}</p>}
          <div className="hb-acts">
            {picked.act?.to && <Link className="hb-btn mint" to={picked.act.to}>{picked.act.label}</Link>}
            {picked.act?.ask && !recent && <button type="button" className="hb-btn mint" disabled={busy} onClick={() => void ask(picked.act!.ask!)}>{busy ? 'Asking them' : picked.act.label}</button>}
            <button type="button" className={`hb-btn ${picked.act?.ask && recent ? 'mint' : 'light'}`} onClick={() => go('write')}>Write to Ralvo</button>
          </div>
        </>
      ))}

      {step === 'write' && picked && <HelpWrite person={person} application={application} kind={picked.kind ?? 'question'} page={page} about={picked.key === 'else' ? undefined : picked.label} onSent={onSent} />}

      {step === 'done' && <><p>They got it in Ralvo and by email. Still nothing tomorrow? Open this again and write to us.</p><div className="hb-acts"><button type="button" className="hb-btn navy" onClick={() => go('shut')}>Done</button></div></>}
    </section>
  );
};

export default HelpBox;
