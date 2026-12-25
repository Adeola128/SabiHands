import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { askForHelp, deviceName } from '../../lib/help';
import { lastTrouble } from '../../lib/net';
import { Broke } from '../../lib/plain';
import './help.css';

/**
 * Says what went wrong, next to the button that failed. If Ralvo itself fails twice, people can hand it to the team
 * without explaining anything: we already know the page, the gig and the fault.
 */
const Wrong: React.FC<{ error: unknown; page: string; application?: string | null; saved?: string }> = ({ error, page, application, saved }) => {
  const [times, setTimes] = useState(0);
  const [state, setState] = useState<'idle' | 'telling' | 'told' | 'missed'>('idle');
  const [made, setMade] = useState('');
  const sent = useRef<string[]>([]);
  const words = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  useEffect(() => {
    if (error instanceof Broke) setTimes((n) => n + 1);
    if (error) setState((now) => (now === 'told' ? now : 'idle'));
  }, [error]);
  if (state === 'told') {
    return (
      <div className="hb-sent" role="status">
        <strong>Leave it with us</strong>
        <p>You don’t need to explain. A person at Ralvo will look and answer you in Help.{saved ? ` ${saved}` : ''}</p>
        <details><summary>See what we sent</summary><ul>{sent.current.map((line) => <li key={line}>{line}</li>)}</ul></details>
        <Link className="hb-btn navy" to={`/dashboard/help/${made}`}>See it in Help</Link>
      </div>
    );
  }
  if (!words) return null;
  const canTell = error instanceof Broke && times > 1 && navigator.onLine !== false;
  const tell = async () => {
    setState('telling');
    const what = lastTrouble();
    sent.current = [`The page: ${page}`, `What you saw: ${words}`, ...(what ? [`What broke: ${what}`] : []), `You tried ${times} times`, `You use: ${deviceName()}`];
    try {
      setMade(await askForHelp({ kind: 'broken', words: `“${page}” didn’t work.\nIt said: ${words}\nTried ${times} times.`, application, page, problem: what || undefined }));
      setState('told');
    } catch {
      setState('missed');
    }
  };
  return (
    <div className={canTell ? 'hb-fail' : 'hb-wrong'} role="alert">
      <p>{words}{!canTell && saved && error instanceof Broke ? ` ${saved}` : ''}</p>
      {canTell && <>
        <p>{state === 'missed' ? 'That didn’t reach us either, so the problem may be bigger. Wait a few minutes, then try again.' : `It isn’t you.${saved ? ` ${saved}` : ''}`}</p>
        <button type="button" className="hb-btn navy" disabled={state === 'telling'} onClick={() => void tell()}>{state === 'telling' ? 'Telling them' : 'Ask Ralvo to sort it out'}</button>
      </>}
    </div>
  );
};

export default Wrong;
