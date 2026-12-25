import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { img } from './helpers';
import { Logo } from './parts';
import './base.css';
import './auth.css';

type Person = 'pair' | 'ngo' | 'flag' | 'phone';

// Height as a share of the door, and a nudge to centre each person
const PEOPLE: Record<Person, [number, number]> = { pair: [86, -6], ngo: [98, 0], flag: [98, -8], phone: [80, -14] };

export const Door: React.FC<{ person: Person; open?: number }> = ({ person, open }) => {
  const [height, nudge] = PEOPLE[person];
  return (
    <div className="r-door" aria-hidden="true" style={open === undefined ? undefined : ({ '--p': open } as React.CSSProperties)}>
      <div className="r-hole" />
      <div className="r-clip">
        <img src={img(person)} alt="" style={{ height: `${height}%`, marginLeft: nudge }} />
      </div>
      <div className="r-leaf" />
    </div>
  );
};

interface ShellProps {
  say: string;
  person: Person;
  /** 0 is shut, 1 is wide open */
  open?: number;
  navy?: boolean;
  /** The door is wide open and the person steps out */
  welcome?: boolean;
  back?: { to: string; label: string };
  aside?: React.ReactNode;
  /** What their answers are making. It sits in front of the door. */
  sofar?: React.ReactNode;
  children: React.ReactNode;
}

/** The frame round every account screen: a door on one side, the form on the other. */
export const AuthShell: React.FC<ShellProps> = ({ say, person, open = 0, navy, welcome, back, aside, sofar, children }) => {
  // Braces matter: newer Chrome returns a promise from scrollTo, and React would treat it as a cleanup
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, []);
  return (
    <div className="ac">
      <main className={`r-v r-fv r-on${navy ? ' r-navy' : ''}${welcome ? ' r-full' : ''}`}>
        <div className={`r-side${sofar ? ' r-so' : ''}`}>
          <Link to="/">
            <Logo tone={navy ? 'light' : 'navy'} height={36} />
          </Link>
          <p className="r-say">{say}</p>
          <Door person={person} open={welcome ? undefined : open} />
          {sofar}
        </div>
        <div className="r-main">
          {(back || aside) && (
            <div className="r-bar2">
              {back ? (
                <Link className="r-lk" to={back.to}>
                  {back.label}
                </Link>
              ) : (
                <span />
              )}
              {aside && <span>{aside}</span>}
            </div>
          )}
          <div className="r-fm">{children}</div>
        </div>
      </main>
    </div>
  );
};
