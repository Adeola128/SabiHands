import React from 'react';

const IMG = '/images/redesign';

export const Logo: React.FC<{ tone?: 'navy' | 'light'; height?: number }> = ({ tone = 'navy', height = 38 }) => (
  <img src={`${IMG}/ralvo-${tone}.svg`} alt="Ralvo" style={{ height, width: 'auto' }} />
);

export const Tick: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg className="r-tk" width={size} height={size} viewBox="0 0 72 72" aria-hidden="true">
    <rect width="72" height="72" rx="22" fill="#2BFFA0" />
    <path
      pathLength={1}
      d="M20 37l11 11 21-23"
      fill="none"
      stroke="#0B1238"
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const Arrow: React.FC = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M4 12h15M13 5.5l6.5 6.5-6.5 6.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
