import React, { useEffect, useState } from 'react';
import { prefersLessMotion } from '../redesign/helpers';

/** A number that counts up to its value when it first shows. */
const CountUp: React.FC<{ to: number }> = ({ to }) => {
  const [shown, setShown] = useState(() => (prefersLessMotion() ? to : 0));

  useEffect(() => {
    if (prefersLessMotion()) {
      setShown(to);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const part = Math.min((now - start) / 1100, 1);
      setShown(Math.round(to * (1 - (1 - part) ** 4)));
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to]);

  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{shown.toLocaleString('en-NG')}</span>;
};

export default CountUp;
