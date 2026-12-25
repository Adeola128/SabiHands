import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Award, Briefcase, Building2, ChartNoAxesColumn, MessageCircleQuestion, ClipboardList, ExternalLink, FileCheck2, History, House, Inbox, Lightbulb, LogOut, Mail, Menu, MessagesSquare, Search, ShieldCheck, TriangleAlert, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import PageGate from '../components/PageGate';
import SignInFirst from '../components/SignInFirst';
import Stuck from '../components/Stuck';
import { adminCall } from '../lib/admin';
import type { Overview } from '../lib/admin';
import { Logo } from '../redesign/parts';
import '../redesign/base.css';
import '../pages/admin/hq.css';

const GROUPS = [
  { name: '', items: [{ to: '/hq', label: 'Home', icon: House }] },
  {
    name: 'Manage',
    items: [
      { to: '/hq/people', label: 'People', icon: Users },
      { to: '/hq/organisations', label: 'Organisations', icon: Building2, count: 'verify' },
      { to: '/hq/gigs', label: 'Gigs', icon: Briefcase },
      { to: '/hq/applications', label: 'Applications', icon: ClipboardList },
      { to: '/hq/submissions', label: 'Submissions', icon: FileCheck2, count: 'work_late' },
      { to: '/hq/certificates', label: 'Certificates', icon: Award },
    ],
  },
  {
    name: 'Look after',
    items: [
      { to: '/hq/inbox', label: 'Inbox', icon: Inbox, count: 'inbox' },
      { to: '/hq/emails', label: 'Emails', icon: Mail },
      { to: '/hq/community', label: 'Community', icon: MessagesSquare, count: 'reports' },
      { to: '/hq/problems', label: 'Problems', icon: TriangleAlert, count: 'problems' },
    ],
  },
  {
    name: 'Product',
    items: [
      { to: '/hq/product', label: 'Numbers', icon: ChartNoAxesColumn },
      { to: '/hq/answers', label: 'Answers', icon: MessageCircleQuestion },
      { to: '/hq/ideas', label: 'Ideas', icon: Lightbulb },
    ],
  },
  {
    name: 'Ralvo team',
    items: [
      { to: '/hq/admins', label: 'Admins', icon: ShieldCheck },
      { to: '/hq/activity', label: 'Activity log', icon: History },
    ],
  },
] as const;

interface Hit { kind: string; id: string; title: string; detail: string }
const PAGE: Record<string, string> = { person: 'people', organisation: 'organisations', gig: 'gigs', certificate: 'people' };

const SearchAll: React.FC = () => {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [words, setWords] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('keydown', keys);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', keys);
      window.removeEventListener('pointerdown', outside);
    };
  }, []);

  useEffect(() => {
    if (words.trim().length < 2) {
      setHits(null);
      return;
    }
    let old = false;
    const timer = setTimeout(async () => {
      const found = await adminCall<Hit[]>('admin_search', { words }).catch(() => []);
      if (old) return;
      setHits(found);
      setAt(0);
    }, 200);
    return () => {
      old = true;
      clearTimeout(timer);
    };
  }, [words]);

  const go = (hit: Hit) => {
    setOpen(false);
    setWords('');
    navigate(`/hq/${PAGE[hit.kind]}/${hit.id}`);
  };
  const showing = open && hits !== null;

  return (
    <div className="hq-search" ref={box}>
      <Search size={20} aria-hidden="true" />
      <input
        ref={input} type="search" value={words} placeholder={window.innerWidth < 640 ? 'Search everything' : 'Find a person, organisation, gig or certificate'} role="combobox" aria-label="Search everything"
        aria-expanded={showing} aria-controls="hq-hits" aria-activedescendant={showing && hits.length ? `hq-hit-${at}` : undefined}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setWords(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          if (!showing || !hits.length) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setAt((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
          }
          if (e.key === 'Enter') go(hits[at]);
        }}
      />
      <kbd>Ctrl K</kbd>
      {showing && (
        <ul id="hq-hits" role="listbox">
          {hits.length === 0 && <li className="none">Nobody and nothing called that.</li>}
          {hits.map((hit, i) => (
            <li key={hit.kind + hit.id} id={`hq-hit-${i}`} role="option" aria-selected={i === at} onPointerEnter={() => setAt(i)} onClick={() => go(hit)}>
              <span><b>{hit.title}</b><small>{hit.detail}</small></span><em>{hit.kind}</em>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const AdminLayout: React.FC = () => {
  const { user, loading, unreachable, checkAgain, signOut } = useAuth();
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [problems, setProblems] = useState(0);
  const { pathname } = useLocation();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [menu, setMenu] = useState(false);
  const [todo, setTodo] = useState<Partial<Overview['todo']>>({});
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    // The database decides who is an admin, never the copy of the role kept in the browser
    setFailed(false);
    adminCall<boolean>('is_admin').then(setAllowed).catch(() => setFailed(true));
  }, [userId, tries]);

  const count = useCallback(() => {
    adminCall<Overview>('admin_overview').then((now) => setTodo(now.todo)).catch(console.error);
    adminCall<number>('admin_open_problems').then(setProblems).catch(console.error);
  }, []);
  useEffect(() => {
    if (!allowed) return;
    count();
    window.addEventListener('hq-changed', count);
    return () => window.removeEventListener('hq-changed', count);
  }, [allowed, count]);

  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', close);
    document.body.style.overflow = 'hidden'; // The page behind the menu shouldn't scroll
    return () => {
      window.removeEventListener('keydown', close);
      document.body.style.overflow = '';
    };
  }, [menu]);

  if (unreachable || (failed && allowed === null)) {
    return <Stuck whole trouble={navigator.onLine ? 'broken' : 'offline'} retry={unreachable ? checkAgain : () => setTries((n) => n + 1)} tries={tries} />;
  }
  if (!loading && !user) return <SignInFirst to="/hq-login" />;
  if (loading || allowed === null) return <div className="hq hq-full"><div className="hq-wait" role="status" aria-label="Opening HQ"><i /><i /><i /></div></div>;
  if (!allowed) {
    return (
      <div className="hq hq-full">
        <div className="hq-card hq-empty">
          <h1>This account can’t open HQ</h1>
          <p>{user?.email} isn’t a Ralvo admin. Ask an admin to add you, or sign in with another account.</p>
          <div className="hq-actions">
            <Link className="hq-btn quiet" to="/">Go to Ralvo</Link>
            <button className="hq-btn" onClick={signOut}>Use another account</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="hq">
      <a className="hq-skip" href="#hq-main">Skip to the page</a>
      <aside className={`hq-side${menu ? ' open' : ''}`}>
        <div className="hq-logo"><Link to="/hq" aria-label="Ralvo HQ home"><Logo tone="light" height={32} /></Link><span>HQ</span>
          <button className="hq-close" onClick={() => setMenu(false)} aria-label="Close menu"><X size={24} aria-hidden="true" /></button>
        </div>
        <nav aria-label="HQ">
          {GROUPS.map((group) => (
            <div key={group.name}>
              {group.name && <h2>{group.name}</h2>}
              {group.items.map((item) => {
                const waiting = 'count' in item ? (item.count === 'problems' ? problems : todo[item.count]) : 0;
                return (
                  <NavLink key={item.to} to={item.to} end={item.to === '/hq'}>
                    <item.icon size={20} aria-hidden="true" />{item.label}
                    {!!waiting && <span aria-label={`${waiting} waiting`}>{waiting}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="hq-me">
          <p title={user?.email}>{user?.email}</p>
          <a href="/" target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden="true" />Open the website</a>
          <button onClick={signOut}><LogOut size={18} aria-hidden="true" />Sign out</button>
        </div>
      </aside>
      {menu && <button className="hq-shade" onClick={() => setMenu(false)} aria-label="Close menu" />}
      <div className="hq-body">
        <div className="hq-top">
          <button className="hq-menu" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu}><Menu size={24} aria-hidden="true" /></button>
          <SearchAll />
        </div>
        <main id="hq-main" tabIndex={-1}><PageGate><Outlet /></PageGate></main>
      </div>
    </div>
  );
};

export default AdminLayout;
