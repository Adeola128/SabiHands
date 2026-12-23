import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Award, Bell, Briefcase, ChartNoAxesColumn, CircleQuestionMark, House, LogOut, Menu, MessageCircle, Plus, Search, Send, Settings, UserRound, Users, UsersRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import LoadingScreen from '../components/LoadingScreen';
import { Logo } from '../redesign/parts';
import '../redesign/base.css';
import '../redesign/landing.css';
import '../redesign/app.css';
import './DashboardLayout.css';

interface DashboardLayoutProps {
  role?: 'volunteer' | 'organization';
}

interface Item {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Also marked as current on the pages below it. */
  deep?: boolean;
}

const VOLUNTEER: Item[] = [
  { to: '/dashboard/volunteer', label: 'Home', icon: House },
  { to: '/dashboard/volunteer/gigs', label: 'Find gigs', icon: Search, deep: true },
  { to: '/dashboard/volunteer/my-gigs', label: 'My gigs', icon: Briefcase },
  { to: '/dashboard/volunteer/applications', label: 'Applications', icon: Send },
  { to: '/dashboard/volunteer/certificates', label: 'Certificates', icon: Award, deep: true },
];
const ORGANISATION: Item[] = [
  { to: '/dashboard/org', label: 'Home', icon: House },
  { to: '/dashboard/org/gigs', label: 'Gigs', icon: Briefcase, deep: true },
  { to: '/dashboard/org/impact', label: 'Impact', icon: ChartNoAxesColumn },
  { to: '/dashboard/org/team', label: 'Team', icon: Users },
  { to: '/dashboard/org/settings', label: 'Settings', icon: Settings },
];
const SHARED: Item[] = [
  { to: '/dashboard/messages', label: 'Messages', icon: MessageCircle },
  { to: '/dashboard/community', label: 'Community', icon: UsersRound, deep: true },
];
const POST: Item = { to: '/dashboard/org/gigs/new', label: 'Post', icon: Plus };
const HELP: Item = { to: '/contact', label: 'Get help', icon: CircleQuestionMark };
const ALERTS: Item = { to: '/dashboard/notifications', label: 'Notifications', icon: Bell };

const FULL_WIDTH = ['/dashboard/messages', '/dashboard/organization/profile', '/dashboard/org/gigs/new', '/dashboard/notifications', '/dashboard/volunteer/profile', '/dashboard/volunteer/settings', '/dashboard/community/recommendations'];

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ role = 'volunteer' }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, loading, signOut } = useAuth();
  const [checkingProfile, setCheckingProfile] = useState(true);
  const [unread, setUnread] = useState(0);
  const more = useRef<HTMLDialogElement>(null);

  const actualRole = user?.user_metadata?.role || role;
  const isVolunteer = actualRole === 'volunteer';

  // People who haven't answered the first questions go back to them
  useEffect(() => {
    if (!user) {
      setCheckingProfile(false);
      return;
    }
    const checkProfile = async () => {
      try {
        if (actualRole === 'volunteer') {
          const { data } = await supabase.from('volunteer_profiles').select('interests, primary_goals').eq('user_id', user.id).single();
          if (!data || (!data.interests?.length && !data.primary_goals?.length)) {
            navigate('/onboarding/volunteer', { replace: true });
            return;
          }
        } else if (actualRole === 'organization') {
          const { data } = await supabase.from('organizations').select('location, focus_area').eq('user_id', user.id).single();
          if (!data || (!data.location && !data.focus_area)) {
            navigate('/onboarding/organization', { replace: true });
            return;
          }
        }
      } catch (err) {
        console.error('Error checking profile:', err);
      } finally {
        setCheckingProfile(false);
      }
    };
    checkProfile();
  }, [user, actualRole, navigate]);

  useEffect(() => {
    more.current?.close?.();
    if (!user) return;
    let open = true;
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_read', false)
      .then(({ count }) => open && setUnread(count ?? 0));
    return () => {
      open = false;
    };
  }, [user, pathname]);

  if (loading || checkingProfile) return <LoadingScreen cover message="Opening Ralvo" />;
  if (!user) return <Navigate to="/login" replace />;

  const name: string = user.user_metadata?.full_name || 'My profile';
  const profile: Item = { to: isVolunteer ? '/dashboard/volunteer/profile' : '/dashboard/organization/profile', label: 'Profile', icon: UserRound };
  const main = isVolunteer ? VOLUNTEER : ORGANISATION;
  const isOn = ({ to, deep, label }: Item) => pathname === to || (!!deep && pathname.startsWith(`${to}/`) && pathname !== POST.to && !pathname.endsWith('/submit')) || (label === 'My gigs' && pathname.endsWith('/submit'));

  const link = (item: Item, count = 0) => (
    <Link key={item.to} to={item.to} aria-current={isOn(item) ? 'page' : undefined}>
      <item.icon size={22} strokeWidth={2.4} aria-hidden="true" />
      {item.label}
      {count > 0 && (
        <b className="a-count">
          {count > 9 ? '9+' : count}
          <span className="a-sr"> unread</span>
        </b>
      )}
    </Link>
  );

  const tabs: Item[] = isVolunteer ? [VOLUNTEER[0], VOLUNTEER[1], VOLUNTEER[2], SHARED[0]] : [ORGANISATION[0], ORGANISATION[1], POST, SHARED[0]];
  const rest = [...main, ...SHARED].filter((item) => !tabs.includes(item));

  const isWide = FULL_WIDTH.some((path) => pathname.startsWith(path)) || pathname.endsWith('/apply') || pathname.endsWith('/edit');
  const isMessages = pathname.startsWith('/dashboard/messages');
  const isCommunity = pathname.startsWith('/dashboard/community');

  return (
    <div className="app-skin a-app">
      <aside className="a-side">
        <Link to="/dashboard" className="a-logo">
          <Logo tone="light" height={36} />
        </Link>
        {!isVolunteer && (
          <Link to={POST.to} className="a-btn a-mint a-post" aria-current={isOn(POST) ? 'page' : undefined}>
            <Plus size={20} strokeWidth={3} aria-hidden="true" />
            Post a gig
          </Link>
        )}
        <nav aria-label="Main">
          {main.map((item) => link(item))}
          <hr />
          {SHARED.map((item) => link(item))}
          {link(ALERTS, unread)}
          {link(HELP)}
        </nav>
        <div className="a-me">
          <Link to={profile.to} aria-current={isOn(profile) ? 'page' : undefined}>
            <i aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</i>
            <span>{name}</span>
          </Link>
          <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out">
            <LogOut size={20} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </aside>

      <header className="a-bar">
        <Link to="/dashboard">
          <Logo height={32} />
        </Link>
        <Link to={ALERTS.to} className="a-bell" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Bell size={24} strokeWidth={2.4} aria-hidden="true" />
          {unread > 0 && <b className="a-count">{unread > 9 ? '9+' : unread}</b>}
        </Link>
      </header>

      <main className={`a-main${isMessages ? ' messages-main' : ''}${isCommunity ? ' community-main' : ''}`}>
        {isWide ? (
          <div className="a-wide">
            <Outlet />
          </div>
        ) : (
          <div className={isCommunity ? 'dashboard-grid-community' : 'dashboard-grid-immersive'}>
            <Outlet />
          </div>
        )}
      </main>

      <nav className="a-tabs" aria-label="Main">
        {tabs.map((item) => link(item))}
        <button type="button" onClick={() => more.current?.showModal()}>
          <Menu size={22} strokeWidth={2.4} aria-hidden="true" />
          More
        </button>
      </nav>

      <dialog className="a-more" ref={more} aria-label="More" onClick={(event) => event.target === more.current && more.current?.close()}>
        <div>
          {rest.map((item) => link(item))}
          {link(ALERTS, unread)}
          {link(profile)}
          {link(HELP)}
          <button type="button" onClick={signOut}>
            <LogOut size={22} strokeWidth={2.4} aria-hidden="true" />
            Sign out
          </button>
          <button type="button" className="a-btn" onClick={() => more.current?.close()}>
            Close
          </button>
        </div>
      </dialog>
    </div>
  );
};

export default DashboardLayout;
