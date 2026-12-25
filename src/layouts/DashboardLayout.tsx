import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import LoadingScreen from '../components/LoadingScreen';
import PageGate from '../components/PageGate';
import SignInFirst from '../components/SignInFirst';
import Stuck from '../components/Stuck';
import type { Trouble } from '../lib/net';
import { Logo } from '../redesign/parts';
import '../redesign/base.css';
import './DashboardLayout.css';
import '../redesign/skin.css';
import '../components/help/help.css';

interface DashboardLayoutProps {
  role?: 'volunteer' | 'organization';
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ role = 'volunteer' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(true);

  const [unread, setUnread] = useState(false);
  const [answers, setAnswers] = useState(0);

  const { user, loading, unreachable, checkAgain, signOut } = useAuth();
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [checks, setChecks] = useState(0);

  // The dot on the bell only shows when there is something new
  useEffect(() => {
    if (!user) return;
    // The page's own data goes first
    const timer = setTimeout(() => {
      void supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .or('channel.eq.in_app,type.eq.application_declined')
        .is('read_at', null)
        .setHeader('x-extra', '1')
        .then(({ count }) => setUnread(!!count));
      countAnswers();
    }, 1200);
    // Answers from Ralvo that haven't been read, shown beside Help
    const countAnswers = () => void supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('type', 'help_answer')
      .is('read_at', null)
      .setHeader('x-extra', '1')
      .then(({ count }) => setAnswers(count ?? 0));
    window.addEventListener('help-seen', countAnswers);
    return () => { clearTimeout(timer); window.removeEventListener('help-seen', countAnswers); };
  }, [user, location.pathname]);

  const actualRole = user?.user_metadata?.role || role;
  const isVolunteer = actualRole === 'volunteer';

  useEffect(() => {
    if (!user) {
      setCheckingProfile(false);
      return;
    }

    // Someone who finished joining is never sent back to it, and never because a check failed
    const mark = `ralvo:joined:${user.id}`;
    let joined = user.user_metadata?.onboarding_complete === true;
    try { joined ||= localStorage.getItem(mark) === 'yes'; } catch { /* asked again each time */ }
    if (joined) {
      setCheckingProfile(false); // nothing to check, so nobody waits
      return;
    }
    const failed = (error: { message?: string }) => {
      setTrouble(!navigator.onLine ? 'offline' : /too long/.test(error.message ?? '') ? 'slow' : 'broken');
    };
    const checkProfile = async () => {
      try {
        if (actualRole === 'volunteer') {
          const { data, error } = await supabase
            .from('volunteer_profiles')
            .select('interests, primary_goals')
            .eq('user_id', user.id)
            .maybeSingle();
          if (error) return failed(error);
          setTrouble(null);

          // New here, with nothing answered yet
          if (!data || ((!data.interests || data.interests.length === 0) && (!data.primary_goals || data.primary_goals.length === 0))) {
            navigate('/onboarding/volunteer', { replace: true });
            return;
          }
        } else if (actualRole === 'organization') {
          const { data, error } = await supabase
            .from('organizations')
            .select('location, focus_area')
            .eq('user_id', user.id)
            .maybeSingle();
          if (error) return failed(error);
          setTrouble(null);

          if (!data || (!data.location && !data.focus_area)) {
            navigate('/onboarding/organization', { replace: true });
            return;
          }
        }
        try { localStorage.setItem(mark, 'yes'); } catch { /* fine */ }
      } catch (err) {
        console.error("Error checking profile:", err);
      } finally {
        setCheckingProfile(false);
      }
    };

    checkProfile();
  }, [user, role, navigate, checks]);

  // Checks again by itself when the network returns
  useEffect(() => {
    if (!trouble && !unreachable) return;
    const again = () => (unreachable ? checkAgain() : setChecks((n) => n + 1));
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [trouble, unreachable, checkAgain]);

  // Every page opens at its top
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  // The mint line slides to the open tab
  const tabs = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const tab = tabs.current?.querySelector<HTMLElement>('.secondary-nav-item.active');
      if (!line.current) return;
      line.current.style.cssText = tab?.offsetWidth ? `--x:${tab.offsetLeft}px;--y:${tab.offsetTop}px;--w:${tab.offsetWidth}px;--h:${tab.offsetHeight}px` : 'opacity:0';
    };
    place();
    void document.fonts?.ready.then(place);
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  });

  const toggleMobileMenu = () => setIsMobileMenuOpen(!isMobileMenuOpen);

  if (unreachable) return <Stuck whole trouble={navigator.onLine ? 'broken' : 'offline'} retry={checkAgain} />;

  if (loading || checkingProfile) {
    return <LoadingScreen cover message="Opening Ralvo" />;
  }

  if (!user) {
    return <SignInFirst />;
  }
  if (trouble) return <Stuck whole trouble={trouble} retry={() => setChecks((n) => n + 1)} tries={checks} />;

  const isFullWidthRoute = location.pathname.includes('/dashboard/messages') || 
    location.pathname.includes('/dashboard/organization/profile') || 
    location.pathname.endsWith('/apply') || 
    location.pathname.includes('/dashboard/org/gigs/new') || 
    location.pathname.endsWith('/edit') || 
    location.pathname.includes('/dashboard/notifications') || 
    location.pathname.includes('/dashboard/volunteer/profile') || 
    location.pathname.includes('/dashboard/volunteer/settings') ||
    location.pathname.includes('/dashboard/community/recommendations');

  const needsMaxWidth = location.pathname.includes('/dashboard/organization/profile') || 
    location.pathname.endsWith('/apply') || 
    location.pathname.includes('/dashboard/org/gigs/new') || 
    location.pathname.endsWith('/edit') || 
    location.pathname.includes('/dashboard/volunteer/profile') || 
    location.pathname.includes('/dashboard/volunteer/settings');

  return (
    <div className="dashboard-container app-skin">
      <header className="dashboard-header">
        <div className="dashboard-header-inner">
          <Link to="/dashboard" className="dashboard-logo">
            <Logo tone="light" height={30} />
          </Link>
          
          <nav className="dashboard-nav">
            <Link to="/dashboard/help" className="nav-help" aria-current={location.pathname.startsWith('/dashboard/help') ? 'page' : undefined}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.3-2.7 4" /><path d="M12 17.3v.01" /></svg>
              Help{answers > 0 && <b aria-label={`${answers} new`}>{answers}</b>}
            </Link>
            <Link to="/dashboard/notifications" className="nav-item" aria-label={unread ? 'Notifications, something new' : 'Notifications'} style={{ position: 'relative' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
              {unread && <span style={{ position: 'absolute', top: '8px', right: '10px', width: '8px', height: '8px', backgroundColor: 'var(--pink-500)', borderRadius: '50%', border: '2px solid var(--white)' }}></span>}
            </Link>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <Link to={isVolunteer ? "/dashboard/volunteer/profile" : "/dashboard/organization/profile"} className="dashboard-profile-btn" style={{ textDecoration: 'none' }}>
                <div className="profile-text">
                  {user?.user_metadata?.full_name || 'My Profile'} <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                </div>
              </Link>
              <button 
                onClick={signOut}
                style={{ background: 'transparent', borderRadius: '10px', padding: '6px 12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }} className="skin-logout"
              >
                Sign out
              </button>
            </div>
          </nav>

          <Link to="/dashboard/notifications" className="phone-bell" aria-label={unread ? 'Notifications, something new' : 'Notifications'}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
            {unread && <span />}
          </Link>
          <button className="mobile-menu-btn" onClick={toggleMobileMenu} aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'} aria-expanded={isMobileMenuOpen}>
            {isMobileMenuOpen ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
            )}
          </button>
        </div>
      </header>

      <nav className={`dashboard-secondary-nav ${isMobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="dashboard-secondary-nav-inner" ref={tabs}>
          <i className="tab-line" ref={line} aria-hidden="true" />
          {isVolunteer ? (
            <>
              <Link to="/dashboard/volunteer" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/volunteer' ? 'active' : ''}`}>
                Home
              </Link>
              <Link to="/dashboard/volunteer/gigs" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/volunteer/gigs' ? 'active' : ''}`}>
                Find a gig
              </Link>
              <Link to="/dashboard/volunteer/applications" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/volunteer/applications' ? 'active' : ''}`}>
                Applications
              </Link>
              <Link to="/dashboard/volunteer/my-gigs" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname.startsWith('/dashboard/volunteer/my-gigs') ? 'active' : ''}`}>
                My Gigs
              </Link>
              <Link to="/dashboard/volunteer/certificates" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/volunteer/certificates' ? 'active' : ''}`}>
                Certificates
              </Link>
            </>
          ) : (
            <>
              <Link to="/dashboard/org" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/org' ? 'active' : ''}`}>
                Overview
              </Link>
              <Link to="/dashboard/org/gigs" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname.includes('/dashboard/org/gigs') ? 'active' : ''}`}>
                Manage Gigs
              </Link>
              <Link to="/dashboard/org/impact" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/org/impact' ? 'active' : ''}`}>
                Impact
              </Link>
              <Link to="/dashboard/org/team" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/org/team' ? 'active' : ''}`}>
                Team
              </Link>
              <Link to="/dashboard/org/settings" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/org/settings' ? 'active' : ''}`}>
                Settings
              </Link>
            </>
          )}
          <Link to="/dashboard/messages" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/messages' ? 'active' : ''}`}>
            Messages
          </Link>
          <Link to="/dashboard/community" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/community' ? 'active' : ''}`}>
            Community
          </Link>
          
          {/* Mobile Only: Profile and Notifications */}
          <div className="mobile-only-nav-items" style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #D6E8DF', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Link to="/dashboard/help" onClick={() => setIsMobileMenuOpen(false)} className="menu-help">
              <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.3-2.7 4" /><path d="M12 17.3v.01" /></svg>
              <span><strong>Help</strong>{answers ? `${answers} new ${answers === 1 ? 'answer' : 'answers'} for you` : 'Answers, and a person to ask'}</span>
            </Link>
            <Link to="/dashboard/notifications" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/notifications' ? 'active' : ''}`}>
              Notifications
            </Link>
            <Link to={isVolunteer ? "/dashboard/volunteer/profile" : "/dashboard/organization/profile"} onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname.endsWith('/profile') ? 'active' : ''}`}>
              Profile
            </Link>
            <button type="button" className="secondary-nav-item skin-menu-signout" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </nav>

      <main className={`dashboard-main ${location.pathname.includes('/dashboard/messages') ? 'messages-main' : ''} ${location.pathname.includes('/dashboard/community') ? 'community-main' : ''}`}>
        <PageGate>
        {isFullWidthRoute ? (
          <div style={{ width: '100%', maxWidth: needsMaxWidth ? '1440px' : 'none', display: 'flex', justifyContent: 'center' }}>
            <Outlet />
          </div>
        ) : (
          <div key={location.pathname} className={location.pathname.includes('/dashboard/community') ? "dashboard-grid-community" : "dashboard-grid-immersive"}>
            <Outlet />
          </div>
        )}
        </PageGate>
      </main>
    </div>
  );
};

export default DashboardLayout;

