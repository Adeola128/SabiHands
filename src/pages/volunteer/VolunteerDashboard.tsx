import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import { motion } from 'framer-motion';
import CountUp from '../../components/CountUp';
import { checkInState, getPlaces, gigClock, gigDate, isOver, isRemoteGig } from '../../lib/gigs';
import GigCard from '../../components/GigCard';

const VolunteerDashboard: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState({ gigsDone: 0, hours: 0, certs: 0, upcoming: 0, waiting: 0 });
  const [nextGig, setNextGig] = useState<any>(null);
  const [recommended, setRecommended] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!user) return;

      // Fetch profile
      const { data: profileData } = await supabase
        .from('volunteer_profiles')
        .select('*')
        .eq('user_id', user.id)
        .single();
      
      if (profileData) setProfile(profileData);

      const [mine, certs, openGigs] = await Promise.all([
        supabase
          .from('applications')
          .select('id, status, gig_id, attendance(attended, hours), gigs(id, title, location, date_start, date_end)')
          .eq('volunteer_id', user.id),
        supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('volunteer_id', user.id),
        supabase
          .from('gigs')
          .select('*, organizations(name, slug, logo_url, verification_status)')
          .eq('status', 'published')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      const applications = (mine.data ?? []) as any[];
      const came = applications.flatMap((app) => app.attendance ?? []).filter((one: any) => one.attended);
      const upcoming = applications
        .filter((app) => app.status === 'accepted' && app.gigs && !isOver(app.gigs))
        .sort((a, b) => (a.gigs.date_start ?? '9').localeCompare(b.gigs.date_start ?? '9'));

      setStats({
        gigsDone: came.length,
        hours: came.reduce((sum: number, one: any) => sum + (one.hours || 0), 0),
        certs: certs.count || 0,
        upcoming: upcoming.length,
        waiting: applications.filter((app) => app.status === 'pending').length,
      });
      setNextGig(upcoming[0] ?? null);

      // Open gigs they have not applied to. Ones that use their skills or are in their state come first.
      const appliedTo = new Set(applications.filter((app) => app.status !== 'withdrawn').map((app) => app.gig_id));
      const rawSkills = profileData?.skills;
      const skills = (Array.isArray(rawSkills) ? rawSkills : String(rawSkills ?? '').split(','))
        .map((skill: string) => skill.trim().toLowerCase())
        .filter(Boolean);
      const home = [profileData?.state, profileData?.location]
        .join(',').toLowerCase().split(',').map((part: string) => part.replace(/\bstate\b|\bnigeria\b/g, '').trim()).filter((part: string) => part.length > 2);

      const picks = (openGigs.data ?? [])
        .filter((gig) => gig.title?.trim() && !isOver(gig) && !appliedTo.has(gig.id))
        .map((gig) => ({
          ...gig,
          matchedSkills: (gig.skills_required ?? []).filter((skill: string) => skills.includes(skill.trim().toLowerCase())),
          locationFit: home.some((part: string) => gig.location?.toLowerCase().includes(part)),
        }))
        .sort((a, b) => b.matchedSkills.length + Number(b.locationFit) - (a.matchedSkills.length + Number(a.locationFit)))
        .slice(0, 12);
      const taken = await getPlaces(picks.map((gig) => gig.id));
      setRecommended(
        picks
          .map((gig) => (taken ? { ...gig, taken: taken[gig.id] ?? 0 } : gig))
          .filter((gig) => !gig.volunteers_needed || (gig.taken ?? 0) < gig.volunteers_needed)
          .slice(0, 3),
      );
      setLoading(false);
    };

    fetchDashboardData();
  }, [user]);

  if (loading) {
    return <LoadingScreen message="Loading dashboard..." fullScreen={true} />;
  }

  const getMilestone = (completed: number) => {
    const target = [1, 5, 10, 25].find((goal) => completed < goal);
    if (!target) return { title: `${completed} gigs done`, target: completed, current: completed, text: 'That’s a record very few people have. Keep it growing.' };
    const left = target - completed;
    return {
      title: target === 1 ? 'Your first gig' : `${target} gigs done`,
      target,
      current: completed,
      text: target === 1 ? 'Finish one gig and get your first certificate.' : `${left} more ${left === 1 ? 'gig' : 'gigs'} to go.`,
    };
  };

  const milestone = getMilestone(stats.gigsDone);
  const progressPercent = milestone.target > milestone.current ? (milestone.current / milestone.target) * 100 : 100;

  return (
    <>
      <aside className="context-col">
        <motion.div 
          className="dash-card glass-card skin-impact"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="dash-card-padding">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--teal-600)' }}></div>
              <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)' }}>{stats.upcoming ? 'You have a gig coming up' : 'Ready to volunteer'}</span>
            </div>
            
            <h2 className="dash-card-title" style={{ fontSize: '16px', marginBottom: '16px' }}>What you’ve done</h2>
            
            <div style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '32px', fontWeight: 700, fontFamily: 'var(--display)', color: 'var(--ink)', margin: '0 0 16px 0', letterSpacing: '-0.02em' }}><CountUp to={stats.hours} /> {stats.hours === 1 ? 'hour' : 'hours'}</h3>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', backgroundColor: 'rgba(255, 255, 255, 0.55)', borderRadius: '14px' }}>
                  <div style={{ width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--purple-100)', borderRadius: '8px', color: 'var(--purple-700)' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                  </div>
                  <div>
                    <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink)' }}>{stats.upcoming}</div>
                    <div style={{ fontSize: '13px', color: 'var(--body)' }}>coming up</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', backgroundColor: 'rgba(255, 255, 255, 0.55)', borderRadius: '14px' }}>
                  <div style={{ width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--teal-100)', borderRadius: '8px', color: 'var(--teal-700)' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
                  </div>
                  <div>
                    <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink)' }}>{stats.waiting}</div>
                    <div style={{ fontSize: '13px', color: 'var(--body)' }}>waiting for an answer</div>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', textAlign: 'center' }}>
              <div style={{ padding: '16px 8px', backgroundColor: 'rgba(255, 255, 255, 0.55)', borderRadius: '14px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--ink)', marginBottom: '4px' }}><CountUp to={stats.gigsDone} /></div>
                <div style={{ fontSize: '12px', color: 'var(--body)', fontWeight: 500 }}>Gigs done</div>
              </div>
              <div style={{ padding: '16px 8px', backgroundColor: 'rgba(255, 255, 255, 0.55)', borderRadius: '14px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--ink)', marginBottom: '4px' }}><CountUp to={stats.certs} /></div>
                <div style={{ fontSize: '12px', color: 'var(--body)', fontWeight: 500 }}>Certificates</div>
              </div>
            </div>
          </div>
        </motion.div>
        
        <motion.div 
          className="dash-card glass-card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
        >
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '15px', marginBottom: '10px', color: 'var(--ink)' }}>{nextGig ? 'Your next gig' : 'No gig booked yet'}</h2>
            {nextGig ? (
              <p style={{ fontSize: '14px', color: 'var(--body)', margin: '0 0 14px', lineHeight: 1.5 }}>
                <strong style={{ color: 'var(--ink)' }}>{nextGig.gigs.title}</strong><br />
                {gigDate(nextGig.gigs.date_start)}{nextGig.gigs.date_start && `, ${gigClock(nextGig.gigs.date_start)}`}
              </p>
            ) : (
              <p style={{ fontSize: '14px', color: 'var(--body)', margin: '0 0 14px', lineHeight: 1.5 }}>When an organisation accepts you, the date shows here.</p>
            )}
            <Link
              className="gig-action"
              style={{ width: '100%' }}
              to={!nextGig ? '/dashboard/volunteer/gigs' : !isRemoteGig(nextGig.gigs) && checkInState(nextGig.gigs) === 'open' ? `/dashboard/volunteer/check-in/${nextGig.id}` : `/dashboard/volunteer/gigs/${nextGig.gigs.id}`}
            >
              {!nextGig ? 'Find a gig' : !isRemoteGig(nextGig.gigs) && checkInState(nextGig.gigs) === 'open' ? 'Check in' : 'See the details'}
            </Link>
          </div>
        </motion.div>
      </aside>

      <div className="main-content">
        
        <motion.div 
          className="hero-section"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          <h1 className="hero-greeting">Let's make a difference, {profile?.full_name ? profile.full_name.split(' ')[0] : 'Volunteer'}!</h1>
          <div className="hero-actions">
            <Link to="/dashboard/volunteer/gigs?place=in-person" className="hero-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              Volunteer in-person
            </Link>
            <Link to="/dashboard/volunteer/gigs?place=remote" className="hero-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
              Volunteer virtually
            </Link>
            <Link to="/dashboard/volunteer/my-gigs" className="hero-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/></svg>
              My gigs
            </Link>
          </div>
        </motion.div>

        <motion.div 
          className="dash-card skin-milestone" 
          style={{ marginBottom: '40px', position: 'relative' }}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <div className="skin-doors" aria-hidden="true">
            <i /><i /><i /><i />
          </div>

          <div className="dash-card-padding" style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '32px 24px', gap: '24px', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 200px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <span className="skin-pill">Next goal</span>
              </div>
              <h2 style={{ fontSize: '28px', fontWeight: 700, margin: '0 0 8px 0', fontFamily: 'var(--display)', letterSpacing: '-0.01em', wordBreak: 'break-word' }}>{milestone.title}</h2>
              <p style={{ fontSize: '15px', margin: '0 0 24px 0', opacity: 0.9, lineHeight: 1.5, maxWidth: '100%' }}>
                {milestone.text}
              </p>
              
              <div style={{ maxWidth: '400px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>
                  <span>Progress</span>
                  <span>{milestone.current} of {milestone.target}</span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: 'rgba(255, 255, 255, 0.2)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div className="skin-fill" style={{ width: `${progressPercent}%` }}></div>
                </div>
              </div>
            </div>
            
            <div className="skin-badge" style={{ '--open': progressPercent / 100 } as React.CSSProperties} aria-hidden="true">
              <div className="skin-badge-door"><i /></div>
            </div>
          </div>
        </motion.div>

        <motion.div 
          className="gig-carousel-wrapper"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <div className="gig-carousel-header">
            <h2 className="gig-carousel-title">{recommended.some((gig) => gig.locationFit || gig.matchedSkills?.length) ? 'Picked for you' : 'Newest gigs'}</h2>
          </div>
          
          <div className="gig-carousel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
            {recommended.length > 0 ? recommended.map(gig => (
              <GigCard key={gig.id} gig={gig} userRole="volunteer" layout="grid" />
            )) : (
              <div style={{ padding: '24px', color: 'var(--muted)', textAlign: 'center', width: '100%' }}>No open gigs right now. New ones show up here as soon as an organisation posts them.</div>
            )}
          </div>
        </motion.div>

      </div>
    </>
  );
};

export default VolunteerDashboard;

