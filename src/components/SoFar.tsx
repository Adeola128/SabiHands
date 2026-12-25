import React from 'react';
import './SoFar.css';

export interface Part { empty: string; said: string[] }
interface Props {
  title: string;
  name: string;
  under?: string;
  underEmpty: string;
  parts: Part[];
  /** How many pieces the whole thing has, and how many are there */
  done: number;
  of: number;
  foot: React.ReactNode;
}

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('') || 'R';
const Steps: React.FC<{ done: number; of: number }> = ({ done, of }) => <div className="sf-bar" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} className={i < done ? 'on' : ''} />)}</div>;

/** The page their answers are making, filling in as they go */
export const SoFar: React.FC<Props> = ({ title, name, under, underEmpty, parts, done, of, foot }) => (
  <section className="sf" aria-label={title}>
    <p className="sf-top"><b>{title}</b><span>{done} of {of}</span></p>
    <Steps done={done} of={of} />
    <div className="sf-who">
      <span className="sf-face" aria-hidden="true">{initials(name)}</span>
      <div><strong>{name}</strong>{under ? <small key={under} className="sf-in">{under}</small> : <small className="sf-gap">{underEmpty}</small>}</div>
    </div>
    <ul className="sf-parts">
      {parts.filter(({ said }) => said.length).map(({ empty, said }) => (
        <li key={empty}>{said.slice(0, 3).map((one) => <span key={one} className="sf-in">{one}</span>)}{said.length > 3 && <em>+{said.length - 3}</em>}</li>
      ))}
      {parts.some(({ said }) => !said.length) && <li>{parts.filter(({ said }) => !said.length).map(({ empty }) => <span key={empty} className="sf-gap">{empty}</span>)}</li>}
    </ul>
    <p className="sf-foot" aria-live="polite">{foot}</p>
  </section>
);

/** The same thing in one line, for phones. It stays in view while they answer. */
export const SoFarLine: React.FC<Props> = ({ title, name, under, parts, done, of }) => {
  const all = [...parts.flatMap((part) => part.said), under].filter(Boolean);
  return (
    <div className="sf-line" aria-hidden="true">
      <span className="sf-face">{initials(name)}</span>
      <div>
        <p><b>{title}</b><span>{done} of {of}</span></p>
        <Steps done={done} of={of} />
        <small>{all.length ? all.join(', ') : 'Your answers build it'}</small>
      </div>
    </div>
  );
};
