import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { topicOf } from '../../lib/choices';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import NextStep from '../../components/NextStep';
import { volunteerStep } from '../../lib/nextStep';
import type { Step } from '../../lib/nextStep';
import CountUp from '../../components/CountUp';
import { getPlaces, isOver } from '../../lib/gigs';
import { PLACE_FIELDS, placeState, toPlace } from '../../lib/place';
import NoGigs from '../../components/NoGigs';
import GigCard from '../../components/GigCard';

const VolunteerDashboard: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState({ gigsDone: 0, hours: 0, certs: 0, upcoming: 0, waiting: 0 });
  const [step, setStep] = useState<Step | null>(null);
  const [recommended, setRecommended] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!user) return;

      // All at once: on a weak network each wait costs more than the answer
      const [{ data: profileData }, invites, mine, certs, openGigs] = await Promise.all([
        supabase.from('volunteer_profiles').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('invitations').select('id, gigs (title, status, date_start, date_end, organizations (name))').eq('volunteer_id', user.id).eq('status', 'pending'),
        supabase
          .from('applications')
          .select(PLACE_FIELDS)
          .eq('volunteer_id', user.id),
        supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('volunteer_id', user.id),
        supabase
          .from('gigs')
          .select('*, organizations(name, slug, logo_url, verification_status)')
          .eq('status', 'published')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (profileData) setProfile(profileData);
      const applications = (mine.data ?? []) as any[];
      const came = applications.flatMap((app) => app.attendance ?? []).filter((one: any) => one.attended);
      // What needs them comes first, then what is coming up
      const upcoming = applications
        .filter((app) => app.status === 'accepted')
        .map((app) => ({ place: toPlace(app), state: placeState(toPlace(app)) }))
        .filter(({ state }) => state.turn !== 'finished' && !['approved', 'missed'].includes(state.key))
        .sort((a, b) => Number(b.state.turn === 'you') - Number(a.state.turn === 'you') || (a.state.due?.getTime() ?? Infinity) - (b.state.due?.getTime() ?? Infinity));

      setStats({
        gigsDone: came.length,
        hours: came.reduce((sum: number, one: any) => sum + (one.hours || 0), 0),
        certs: certs.count || 0,
        upcoming: upcoming.length,
        waiting: applications.filter((app) => app.status === 'pending').length,
      });

      // Open gigs they have not applied to. Ones about what they care about, near them, or using their skills come first.
      const appliedTo = new Set(applications.filter((app) => app.status !== 'withdrawn').map((app) => app.gig_id));
      const rawSkills = profileData?.skills;
      const skills = (Array.isArray(rawSkills) ? rawSkills : String(rawSkills ?? '').split(','))
        .map((skill: string) => skill.trim().toLowerCase())
        .filter(Boolean);
      const home = [profileData?.state, profileData?.location]
        .join(',').toLowerCase().split(',').map((part: string) => part.replace(/\bstate\b|\bnigeria\b/g, '').trim()).filter((part: string) => part.length > 2);

      const causes = new Set(((profileData?.interests ?? []) as string[]).map(topicOf).filter(Boolean));
      const fits = (gig: { matchedSkills: string[]; locationFit: boolean; causeFit: boolean }) => gig.matchedSkills.length + Number(gig.locationFit) + Number(gig.causeFit);

      const picks = (openGigs.data ?? [])
        .filter((gig) => gig.title?.trim() && !isOver(gig) && !appliedTo.has(gig.id))
        .map((gig) => ({
          ...gig,
          matchedSkills: (gig.skills_required ?? []).filter((skill: string) => skills.includes(skill.trim().toLowerCase())),
          locationFit: home.some((part: string) => gig.location?.toLowerCase().includes(part)),
          causeFit: !!gig.category && causes.has(topicOf(gig.category)),
        }))
        .sort((a, b) => fits(b) - fits(a))
        .slice(0, 12);
      const show = (list: any[]) => {
        const best = list.filter((gig) => !gig.volunteers_needed || (gig.taken ?? 0) < gig.volunteers_needed).slice(0, 3);
        setRecommended(best);
        setStep(volunteerStep({ ...facts, gig: best[0] ?? null }));
      };
      const facts = {
        places: upcoming,
        invites: ((invites.data ?? []) as any[]).filter((one) => one.gigs?.status === 'published' && !isOver(one.gigs)).map((one) => ({ gig: one.gigs.title, org: one.gigs.organizations?.name })),
        waiting: applications.filter((app) => app.status === 'pending' && app.gigs && !isOver(app.gigs)).map((app) => ({ gig: app.gigs.title, org: app.gigs.organizations?.name })),
        done: came.length,
        profile: profileData ?? null,
      };
      show(picks);
      setLoading(false);
      // How many places are left comes a moment later, so nobody waits for it
      const taken = picks.length ? await getPlaces(picks.map((gig) => gig.id)) : null;
      if (taken) show(picks.map((gig) => ({ ...gig, taken: taken[gig.id] ?? 0 })));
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

  const hasRecord = !!(stats.gigsDone || stats.hours || stats.certs || stats.upcoming || stats.waiting);

  return (
    <>
      <aside className="context-col">
        {hasRecord ? (
        <div className="dash-card glass-card skin-impact rise">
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
        </div>
        ) : (
          <div className="dash-card skin-impact home-soon rise">
            <h2 className="dash-card-title">What one gig gives you</h2>
            <ul>
              <li>Hours on your record</li>
              <li>A certificate employers can check</li>
              <li>A few words from the organisation</li>
            </ul>
          </div>
        )}
      </aside>

      <div className="main-content first">
        <h1 className="hero-greeting" style={{ marginBottom: '20px' }}>Hi {profile?.full_name ? profile.full_name.split(' ')[0] : 'there'}</h1>
        {step && <NextStep step={step} />}

        <div className="gig-carousel-wrapper rise">
          <div className="gig-carousel-header">
            <h2 className="gig-carousel-title">{recommended.some((gig) => gig.locationFit || gig.causeFit || gig.matchedSkills?.length) ? 'Picked for you' : recommended.length ? 'Newest gigs' : 'Gigs'}</h2>
          </div>
          <div className="gig-carousel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))', gap: '20px' }}>
            {recommended.length > 0 ? recommended.map(gig => (
              <GigCard key={gig.id} gig={gig} userRole="volunteer" layout="grid" />
            )) : (
              <NoGigs />
            )}
          </div>
          {recommended.length > 0 && <div style={{ marginTop: '24px' }}>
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
          </div>}
        </div>

        <div className="dash-card skin-milestone" style={{ marginBottom: '40px', position: 'relative' }}>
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
        </div>
      </div>
    </>
  );
};

export default VolunteerDashboard;
