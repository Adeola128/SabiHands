import React, { useState, useEffect } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { motion } from 'framer-motion';
import LoadingScreen from '../components/LoadingScreen';
import PageGate from '../components/PageGate';
import SignInFirst from '../components/SignInFirst';
import Stuck from '../components/Stuck';
import type { Trouble } from '../lib/net';
import { Logo } from '../redesign/parts';
import '../redesign/base.css';
import './DashboardLayout.css';
import '../redesign/skin.css';

interface DashboardLayoutProps {
  role?: 'volunteer' | 'organization';
}

const BANNER_KEY = 'ralvo:profile-reminder-closed';

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ role = 'volunteer' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(true);
  const [isProfileIncomplete, setIsProfileIncomplete] = useState(false);
  const [isBannerDismissed, setIsBannerDismissed] = useState(() => localStorage.getItem(BANNER_KEY) === 'yes');

  const [unread, setUnread] = useState(false);

  const { user, loading, unreachable, checkAgain, signOut } = useAuth();
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [checks, setChecks] = useState(0);

  // The dot on the bell only shows when there is something new
  useEffect(() => {
    if (!user) return;
    void supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .or('channel.eq.in_app,type.eq.application_declined')
      .is('read_at', null)
      .setHeader('x-extra', '1')
      .then(({ count }) => setUnread(!!count));
  }, [user, location.pathname]);

  const actualRole = user?.user_metadata?.role || role;
  const isVolunteer = actualRole === 'volunteer';

  useEffect(() => {
    if (!user) {
      setCheckingProfile(false);
      return;
    }

    // Someone who finished joining is never sent back to it, and never because a check failed
    const joined = user.user_metadata?.onboarding_complete === true;
    if (joined) setCheckingProfile(false); // no need to keep them waiting for the answer
    const failed = (error: { message?: string }) => {
      if (!joined) setTrouble(!navigator.onLine ? 'offline' : /too long/.test(error.message ?? '') ? 'slow' : 'broken');
    };
    const checkProfile = async () => {
      try {
        if (actualRole === 'volunteer') {
          const { data, error } = await supabase
            .from('volunteer_profiles')
            .select('interests, primary_goals, bio, avatar_url, skills')
            .eq('user_id', user.id)
            .maybeSingle();
          if (error) return failed(error);
          setTrouble(null);

          // New here, with nothing answered yet
          if (!joined && (!data || ((!data.interests || data.interests.length === 0) && (!data.primary_goals || data.primary_goals.length === 0)))) {
            navigate('/onboarding/volunteer', { replace: true });
            return;
          }

          // Check for incomplete profile
          if (!data?.bio || !data.avatar_url || !data.skills || data.skills.length === 0) {
            setIsProfileIncomplete(true);
          } else {
            setIsProfileIncomplete(false);
          }
        } else if (actualRole === 'organization') {
          const { data, error } = await supabase
            .from('organizations')
            .select('location, focus_area')
            .eq('user_id', user.id)
            .maybeSingle();
          if (error) return failed(error);
          setTrouble(null);

          if (!joined && (!data || (!data.location && !data.focus_area))) {
            navigate('/onboarding/organization', { replace: true });
            return;
          }
        }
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
            <Link to="/dashboard/notifications" className="nav-item" style={{ position: 'relative' }}>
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

          <button className="mobile-menu-btn" onClick={toggleMobileMenu}>
            {isMobileMenuOpen ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
            )}
          </button>
        </div>
      </header>

      {isVolunteer && isProfileIncomplete && !isBannerDismissed && location.pathname.replace(/\/$/, '') === '/dashboard/volunteer' && (
        <div className="profile-incomplete-wrapper">
          <div className="profile-incomplete-banner">
            <button aria-label="Close this reminder" onClick={() => { localStorage.setItem(BANNER_KEY, 'yes'); setIsBannerDismissed(true); }} style={{ position: 'absolute', top: '12px', right: '12px', background: 'none', border: 'none', color: 'var(--amber-500)', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', transition: 'background-color 0.2s' }} onMouseOver={e => e.currentTarget.style.backgroundColor = 'var(--amber-100)'} onMouseOut={e => e.currentTarget.style.backgroundColor = 'transparent'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
            <div className="profile-incomplete-content">
              <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'var(--amber-100)', color: 'var(--amber-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              </div>
              <div>
                <h4>Your profile isn’t finished</h4>
                <p>Organisations read it before they accept you. Add a photo, a short bio and your skills.</p>
              </div>
            </div>
            <Link to="/dashboard/volunteer/settings" className="profile-incomplete-btn">
              Finish my profile
            </Link>
          </div>
        </div>
      )}

      <nav className={`dashboard-secondary-nav ${isMobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="dashboard-secondary-nav-inner">
          {isVolunteer ? (
            <>
              <Link to="/dashboard/volunteer" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/volunteer' ? 'active' : ''}`}>
                Home
                {location.pathname === '/dashboard/volunteer' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
              <Link to="/dashboard/volunteer/gigs" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/volunteer/gigs' ? 'active' : ''}`}>
                Find a gig
                {location.pathname === '/dashboard/volunteer/gigs' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
              <Link to="/dashboard/volunteer/applications" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/volunteer/applications' ? 'active' : ''}`}>
                Applications
                {location.pathname === '/dashboard/volunteer/applications' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
              <Link to="/dashboard/volunteer/my-gigs" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname.startsWith('/dashboard/volunteer/my-gigs') ? 'active' : ''}`}>
                My Gigs
                {location.pathname.startsWith('/dashboard/volunteer/my-gigs') && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
              <Link to="/dashboard/volunteer/certificates" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/volunteer/certificates' ? 'active' : ''}`}>
                Certificates
                {location.pathname === '/dashboard/volunteer/certificates' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
            </>
          ) : (
            <>
              <Link to="/dashboard/org" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/org' ? 'active' : ''}`}>
                Overview
                {location.pathname === '/dashboard/org' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
              <Link to="/dashboard/org/gigs" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname.includes('/dashboard/org/gigs') ? 'active' : ''}`}>
                Manage Gigs
                {location.pathname.includes('/dashboard/org/gigs') && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
              <Link to="/dashboard/org/impact" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/org/impact' ? 'active' : ''}`}>
                Impact
                {location.pathname === '/dashboard/org/impact' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
              <Link to="/dashboard/org/team" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/org/team' ? 'active' : ''}`}>
                Team
                {location.pathname === '/dashboard/org/team' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
              <Link to="/dashboard/org/settings" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/org/settings' ? 'active' : ''}`}>
                Settings
                {location.pathname === '/dashboard/org/settings' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              </Link>
            </>
          )}
          <Link to="/dashboard/messages" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/messages' ? 'active' : ''}`}>
            Messages
            {location.pathname === '/dashboard/messages' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
          </Link>
          <Link to="/dashboard/community" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/community' ? 'active' : ''}`}>
            Community
            {location.pathname === '/dashboard/community' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
          </Link>
          
          {/* Mobile Only: Profile and Notifications */}
          <div className="mobile-only-nav-items" style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #D6E8DF', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Link to="/dashboard/notifications" onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname === '/dashboard/notifications' ? 'active' : ''}`}>
              Notifications
              {location.pathname === '/dashboard/notifications' && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
            </Link>
            <Link to={isVolunteer ? "/dashboard/volunteer/profile" : "/dashboard/organization/profile"} onClick={() => setIsMobileMenuOpen(false)} className={`secondary-nav-item ${location.pathname.endsWith('/profile') ? 'active' : ''}`}>
              Profile
              {location.pathname.endsWith('/profile') && <motion.span className="tab-line" layoutId="tab-line" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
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

