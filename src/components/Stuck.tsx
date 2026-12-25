import React, { useState } from 'react';
import { pageName } from '../lib/help';
import type { Trouble } from '../lib/net';
import './Stuck.css';

const SAY: Record<Trouble, [string, string]> = {
  offline: ['You’re offline', 'This page will open by itself when your data is back.'],
  slow: ['This is taking too long', 'Your network may be weak. Try again, or give it a minute.'],
  broken: ['This page didn’t load', 'We couldn’t get it from Ralvo. Try again in a moment.'],
};

/** What people see when a page can't load: what happened, and one way forward. */
const Stuck: React.FC<{ trouble: Trouble; retry: () => void; whole?: boolean; tries?: number }> = ({ trouble, retry, whole, tries = 0 }) => {
  const [busy, setBusy] = useState(false);
  const [title, text] = SAY[trouble];
  return (
    <div className={`stuck${whole ? ' whole' : ''}`} role="alert">
      <div className="stuck-door" aria-hidden="true"><i /></div>
      <h1>{title}</h1>
      <p>{text}</p>
      <button type="button" disabled={busy} onClick={() => { setBusy(true); setTimeout(() => setBusy(false), 1500); retry(); }}>{busy ? 'Trying' : 'Try again'}</button>
      {tries > 1 && trouble !== 'offline' && <a href={window.location.pathname.startsWith('/dashboard') && !whole ? `/dashboard/help?write=broken&on=${encodeURIComponent(pageName(window.location.pathname))}` : '/contact'}>Still stuck? Tell us</a>}
    </div>
  );
};

export default Stuck;
