import React, { useEffect, useState } from 'react';
import './LoadingScreen.css';

interface LoadingScreenProps {
  message?: string;
  /** Fills the space it is in, for a whole page. */
  fullScreen?: boolean;
  /** Covers the window in mint, for when the app itself is starting. */
  cover?: boolean;
}

/** Ralvo's door, opening and closing while something loads. It waits a moment first, so quick loads don't flash. */
const LoadingScreen: React.FC<LoadingScreenProps> = ({ message = 'Loading', fullScreen = false, cover = false }) => {
  // The app itself is taking long to open: say so, and let them try again
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!cover) return;
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, [cover]);
  return (
  <div className={`door-load${cover ? ' is-cover' : fullScreen ? ' is-page' : ''}`} role="status">
    <div className="door-load-frame" aria-hidden="true">
      <i />
    </div>
    <p>{message.replace(/[.…]+$/, '')}</p>
    {slow && (
      <div className="door-load-slow">
        <p>Your network is slow. Still trying.</p>
        <button type="button" onClick={() => window.location.reload()}>Try again</button>
      </div>
    )}
  </div>
  );
};

export default LoadingScreen;
