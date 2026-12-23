import React from 'react';
import './LoadingScreen.css';

interface LoadingScreenProps {
  message?: string;
  /** Fills the space it is in, for a whole page. */
  fullScreen?: boolean;
  /** Covers the window in mint, for when the app itself is starting. */
  cover?: boolean;
}

/** Ralvo's door, opening and closing while something loads. It waits a moment first, so quick loads don't flash. */
const LoadingScreen: React.FC<LoadingScreenProps> = ({ message = 'Loading', fullScreen = false, cover = false }) => (
  <div className={`door-load${cover ? ' is-cover' : fullScreen ? ' is-page' : ''}`} role="status">
    <div className="door-load-frame" aria-hidden="true">
      <i />
    </div>
    <p>{message.replace(/[.…]+$/, '')}</p>
  </div>
);

export default LoadingScreen;
