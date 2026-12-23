import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Logo } from '../redesign/parts';
import './Header.css'; // Shared: other layouts still use some of these classes
import '../redesign/base.css';
import '../redesign/landing.css';

const LINKS = [
  { id: 'gigs', label: 'Find a gig' },
  { id: 'how', label: 'How it works' },
  { id: 'certificate', label: 'Check a certificate' },
  { id: 'ngos', label: 'For NGOs' },
];

const Header: React.FC = () => {
  const menu = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState('');
  // The community page still leaves room at the top for the old floating menu, so the bar sits over that space
  const over = useLocation().pathname === '/community';

  // Mark the section being read. On pages without these sections, nothing is marked.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const watcher = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) =>
          setCurrent((was) => (entry.isIntersecting ? entry.target.id : was === entry.target.id ? '' : was)),
        ),
      { rootMargin: '-45% 0px -54% 0px' },
    );
    LINKS.forEach(({ id }) => {
      const section = document.getElementById(id);
      if (section) watcher.observe(section);
    });
    return () => watcher.disconnect();
  }, []);

  const close = () => menu.current?.close();
  const delay = (i: number) => ({ '--i': i }) as React.CSSProperties;

  return (
    <div className={`rv r-top${over ? ' r-over' : ''}`}>
      <header className="r-bar">
        <div className="r-in r-nav">
          <Link to="/">
            <Logo />
          </Link>
          <nav aria-label="Main">
            {LINKS.map(({ id, label }) => (
              <Link key={id} to={`/#${id}`} className={current === id ? 'r-on' : undefined}>
                {label}
              </Link>
            ))}
          </nav>
          <Link className="r-si" to="/login">
            Sign in
          </Link>
          <Link className="r-bt r-nv" to="/signup">
            Join free
          </Link>
          <button className="r-menu" type="button" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}>
            Menu
          </button>
        </div>
      </header>
      <dialog className="r-mm" ref={menu} aria-label="Menu">
        <button type="button" onClick={close}>
          Close
        </button>
        {LINKS.map(({ id, label }, i) => (
          <Link key={id} to={`/#${id}`} style={delay(i)} onClick={close}>
            {label}
          </Link>
        ))}
        <Link to="/login" style={delay(4)} onClick={close}>
          Sign in
        </Link>
        <Link to="/signup" style={{ ...delay(5), color: '#2BFFA0' }} onClick={close}>
          Join free
        </Link>
      </dialog>
    </div>
  );
};

export default Header;
