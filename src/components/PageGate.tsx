import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { dismissStale, openPage, pageReady, useNet } from '../lib/net';
import ErrorBoundary from './ErrorBoundary';
import LoadingScreen from './LoadingScreen';
import Stuck from './Stuck';

const Ready: React.FC<{ at: string }> = ({ at }) => {
  useEffect(() => pageReady(at), [at]);
  return null;
};

/**
 * Wraps the page inside a layout. If anything the page needs didn't load, people are told so and can try again,
 * with the menu still there. The page underneath never gets to show a false zero or "nothing here".
 */
const PageGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const [tries, setTries] = useState(0);
  const at = `${pathname}#${tries}`;
  openPage(at); // before the page below starts its requests
  const { trouble, stale, waiting, online } = useNet();
  const retry = () => setTries((n) => n + 1);

  // Loads again by itself when the network returns
  const wasOffline = useRef(false);
  useEffect(() => {
    if (!online) wasOffline.current = true;
    else if (wasOffline.current) {
      wasOffline.current = false;
      if (trouble) retry();
    }
  }, [online, trouble]);

  return (
    <>
      {trouble && <Stuck trouble={online || trouble !== 'offline' ? trouble : 'offline'} retry={retry} tries={tries} />}
      {!trouble && waiting && <div className="netbar" role="status">Slow network. Still trying.<button type="button" onClick={retry}>Try again</button></div>}
      {!trouble && stale && online && <div className="netbar" role="status">We couldn’t refresh this page.<button type="button" onClick={dismissStale}>OK</button></div>}
      <div key={tries} style={{ display: trouble ? 'none' : 'contents' }}>
        <ErrorBoundary inside at={pathname}>
          <React.Suspense fallback={<LoadingScreen message="Opening" fullScreen />}>{children}<Ready at={at} /></React.Suspense>
        </ErrorBoundary>
      </div>
    </>
  );
};

export default PageGate;
