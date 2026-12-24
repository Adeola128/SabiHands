import React from 'react';
import { report } from './net';
import Stuck from '../components/Stuck';

const LAST = 'ralvo:fresh';
const reachable = () => fetch(`/favicon.svg?${Date.now()}`, { cache: 'no-store' }).then((answer) => answer.ok, () => false);

/** Loads the newest Ralvo, but only when it can be reached, so nobody lands on the browser's own error page */
export const freshStart = async () => {
  if (!(await reachable())) return false;
  window.location.reload();
  return true;
};

/** Shown when a page's own file can't be fetched: the network dropped, or Ralvo was updated while they had it open */
const NoFile: React.FC = () => {
  React.useEffect(() => {
    let last = 0;
    try { last = Number(sessionStorage.getItem(LAST)) || 0; } catch { /* try once anyway */ }
    if (navigator.onLine && Date.now() - last > 20000) {
      try { sessionStorage.setItem(LAST, String(Date.now())); } catch { /* fine */ }
      void freshStart();
    }
    const back = () => void freshStart();
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, []);
  return <Stuck trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => void freshStart()} />;
};

export const lazyPage = (load: () => Promise<{ default: React.ComponentType<any> }>) =>
  React.lazy(() => load().catch((error) => {
    if (navigator.onLine) report('update', `A page file didn’t load: ${(error as Error).message}`);
    return { default: NoFile };
  }));
