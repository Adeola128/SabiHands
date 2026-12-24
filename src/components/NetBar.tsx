import React, { useEffect, useRef, useState } from 'react';
import { useNet } from '../lib/net';
import './Stuck.css';

/** Says when the network is gone, and when it is back. */
const NetBar: React.FC = () => {
  const { online, trouble } = useNet();
  const [back, setBack] = useState(false);
  const was = useRef(online);
  useEffect(() => {
    if (online === was.current) return;
    was.current = online;
    if (!online) return setBack(false);
    setBack(true);
    const timer = setTimeout(() => setBack(false), 2500);
    return () => clearTimeout(timer);
  }, [online]);
  if (online && !back) return null;
  if (!online && trouble === 'offline') return null; // the page itself is saying it
  return <div className={`netbar${online ? ' back' : ''}`} role="status">{online ? 'You’re back online' : 'You’re offline. We’ll carry on when your data is back.'}</div>;
};

export default NetBar;
