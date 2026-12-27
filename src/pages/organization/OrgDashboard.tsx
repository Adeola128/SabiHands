import CountUp from '../../components/CountUp';
import { coverFor } from '../../redesign/helpers';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import OnboardingChecklist from '../../components/dashboard/OnboardingChecklist';
import NextStep from '../../components/NextStep';
import { orgStep } from '../../lib/nextStep';
import type { Step } from '../../lib/nextStep';
import { myOrganisation } from '../../lib/myOrg';
import { isOver } from '../../lib/gigs';

const OrgDashboard: React.FC = () => {
  const { user } = useAuth();
  const [org, setOrg] = useState<any>(null);
  const [stats, setStats] = useState({ activeGigs: 0, pending: 0, pendingSubs: 0, volunteersEngaged: 0, certsIssued: 0, teamMembers: 0 });
  const [pendingApplicants, setPendingApplicants] = useState<any[]>([]);
  const [pendingSubmissions, setPendingSubmissions] = useState<any[]>([]);
  const [activeGigs, setActiveGigs] = useState<any[]>([]);
  const [step, setStep] = useState<Step | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      if (!user) return;
      
      const { data: orgData } = await myOrganisation();
        
      if (!orgData) return;
      setOrg(orgData);

      // All at once: on a weak network each wait costs more than the answer
      const mine = <T,>(query: T): T => (query as any).eq('gigs.organization_id', orgData.id);
      const [gigsRes, waiting, sent, accepted, certs, team] = await Promise.all([
        supabase.from('gigs').select('*').eq('organization_id', orgData.id).order('created_at', { ascending: false }).limit(200),
        mine(supabase.from('applications').select('*, volunteer_profiles(full_name), gigs!inner(title, organization_id)', { count: 'exact' })).eq('status', 'pending').order('applied_at', { ascending: true }).limit(5),
        mine(supabase.from('submissions').select('*, applications(volunteer_profiles(full_name)), gigs!inner(title, organization_id)', { count: 'exact' })).eq('status', 'pending').order('submitted_at', { ascending: true }).limit(5),
        mine(supabase.from('applications').select('volunteer_id, gig_id, checked_in_at, volunteer_profiles(full_name), attendance (id, attended), gigs!inner(organization_id)')).eq('status', 'accepted'),
        mine(supabase.from('certificates').select('id, gigs!inner(organization_id)', { count: 'exact', head: true })),
        supabase.from('organization_members').select('*', { count: 'exact', head: true }).eq('organization_id', orgData.id),
      ]);
      const gigs = (gigsRes.data ?? []) as any[];
      const open = gigs.filter((gig) => ['published', 'active'].includes(gig.status) && !isOver(gig));
      setActiveGigs(open.slice(0, 3));
      const pendingAppsData = (waiting.data ?? []) as any[];
      const pendingSubsData = (sent.data ?? []) as any[];
      setPendingApplicants(pendingAppsData);
      setPendingSubmissions(pendingSubsData);
      const acceptedApps = (accepted.data ?? []) as any[];
      const uniqueVolunteers = new Set(acceptedApps.map((one) => one.volunteer_id)).size;
      const nobodyMarked = (gig: any) => {
        const team = acceptedApps.filter((one) => one.gig_id === gig.id);
        return team.length > 0 && team.every((one) => ![one.attendance ?? []].flat().length);
      };
      const activeGigsCount = open.length, pendingAppsCount = waiting.count, pendingSubsCount = sent.count, certsCount = certs.count, teamCount = team.count;
      // Checked in, and nobody has said yes or no yet. The busiest gig first.
      const hereNow = gigs.filter((gig) => !gig.cancelled_at).map((gig) => ({ gig_id: gig.id, gig: gig.title, names: acceptedApps.filter((one) => one.gig_id === gig.id && one.checked_in_at && ![one.attendance ?? []].flat().length).map((one) => [one.volunteer_profiles].flat()[0]?.full_name || 'A volunteer') })).filter((one) => one.names.length).sort((a, b) => b.names.length - a.names.length);
      setStep(orgStep({
        org: orgData,
        here: hereNow,
        work: pendingSubsData.map((one) => ({ gig_id: one.gig_id, application_id: one.application_id, gig: one.gigs?.title, name: one.applications?.volunteer_profiles?.full_name })),
        applicants: { count: waiting.count ?? 0, first: pendingAppsData[0] && { gig_id: pendingAppsData[0].gig_id, gig: pendingAppsData[0].gigs?.title, name: pendingAppsData[0].volunteer_profiles?.full_name } },
        unmarked: gigs.filter((gig) => gig.type !== 'skilled' && !gig.cancelled_at && ['published', 'active'].includes(gig.status) && isOver(gig) && nobodyMarked(gig)),
        gigs: open,
        everPosted: gigs.some((gig) => gig.status !== 'draft'),
      }));

      setStats({
        activeGigs: activeGigsCount || 0,
        pending: pendingAppsCount || 0,
        pendingSubs: pendingSubsCount || 0,
        volunteersEngaged: uniqueVolunteers,
        certsIssued: certsCount || 0,
        teamMembers: teamCount || 0
      });
      setLoading(false);
    };

    fetchDashboard();
  }, [user]);

  const statsItems = [
    { label: 'Active Gigs', value: stats.activeGigs, icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>, bg: 'var(--purple-50)', color: 'var(--purple-600)' },
    { label: 'Pending Applicants', value: stats.pending, icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>, bg: 'var(--teal-50)', color: 'var(--teal-600)' },
    { label: 'Pending Submissions', value: stats.pendingSubs, icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>, bg: 'var(--purple-50)', color: 'var(--purple-600)' },
    { label: 'Volunteers Engaged', value: stats.volunteersEngaged, icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>, bg: 'var(--teal-50)', color: 'var(--teal-600)' },
  ];

  if (loading) return <LoadingScreen message="Loading dashboard..." fullScreen={true} />;

  return (
    <>
      {/* ── SIDEBAR ── */}
      <aside className="context-col">
        {/* Stats */}
        <div className="dash-card glass-card skin-impact rise">
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '15px', marginBottom: '16px' }}>Organisation Overview</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {statsItems.map(s => (
                <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px', backgroundColor: 'rgba(255, 255, 255, 0.55)', borderRadius: '14px' }}>
                  <div style={{ width: '34px', height: '34px', borderRadius: '8px', backgroundColor: s.bg, color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{s.icon}</div>
                  <div>
                    <div style={{ fontSize: '17px', fontWeight: 700, color: 'var(--ink)', lineHeight: 1 }}>{typeof s.value === 'number' ? <CountUp to={s.value} /> : s.value}</div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 500, marginTop: '2px' }}>{s.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* ── MAIN CONTENT ── */}
      <div className="main-content first">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
          <h1 className="hero-greeting" style={{ margin: 0 }}>{org?.name || 'Your organisation'}</h1>
          {step?.to !== '/dashboard/org/gigs/new' && step?.also?.to !== '/dashboard/org/gigs/new' && <Link to="/dashboard/org/gigs/new" className="gig-action">Post a gig</Link>}
        </div>
        {step && <NextStep step={step} />}

        {/* Everything waiting for an answer, when there is more than the next step shows */}
        {pendingApplicants.length + pendingSubmissions.length > 0 && <div className="dash-card glass-card rise" style={{ marginBottom: '32px', boxShadow: 'inset 0 7px #2BFFA0' }}>
          <div className="dash-card-header">
            <h2 className="dash-card-title">Waiting for you</h2>
            <span style={{ fontSize: '13px', fontWeight: 600, backgroundColor: 'var(--amber-50)', color: 'var(--amber-700)', padding: '4px 10px', borderRadius: '99px' }}>{stats.pending + stats.pendingSubs}</span>
          </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
              {pendingApplicants.map((a, i) => {
                const name = a.volunteer_profiles?.full_name || 'Volunteer';
                const initials = name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();
                return (
                  <div key={`app-${i}`} className="gig-media-card" style={{ alignItems: 'center' }}>
                    {/* Avatar */}
                    <div style={{ width: '68px', minWidth: '68px', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingLeft: '20px' }}>
                      <div style={{ width: '44px', height: '44px', flexShrink: 0, borderRadius: '14px', backgroundColor: 'var(--purple-600)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '14px', fontFamily: 'var(--display)' }}>{initials}</div>
                    </div>
                    
                    <div className="gig-media-body" style={{ padding: '16px' }}>
                      <div className="gig-media-header" style={{ marginBottom: '6px' }}>
                        <div>
                          <h3 className="gig-media-title" style={{ fontSize: '16px', marginBottom: '2px' }}>{name}</h3>
                          <p className="gig-media-org" style={{ fontSize: '13px' }}>Applied for <strong>{a.gigs?.title}</strong></p>
                        </div>
                        <span style={{ fontSize: '12px', color: 'var(--muted)', flexShrink: 0 }}>
                          {new Date(a.applied_at).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" })}
                        </span>
                      </div>
                    </div>
                    <div style={{ padding: '16px 20px 16px 8px', display: 'flex', gap: '8px', flexShrink: 0 }}>
                      <Link to={`/dashboard/org/gigs/${a.gig_id}/applicants`} className="gig-action" style={{ textDecoration: 'none', padding: '8px 16px', fontSize: '13px' }}>Review</Link>
                    </div>
                  </div>
                )
              })}
              
              {pendingSubmissions.map((s, i) => {
                const name = s.applications?.volunteer_profiles?.full_name || 'Volunteer';
                const initials = name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();
                return (
                  <div key={`sub-${i}`} className="gig-media-card" style={{ alignItems: 'center', borderTop: i === 0 && pendingApplicants.length > 0 ? '1px solid #D6E8DF' : 'none' }}>
                    <div style={{ width: '68px', minWidth: '68px', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingLeft: '20px' }}>
                      <div style={{ width: '44px', height: '44px', flexShrink: 0, borderRadius: '14px', backgroundColor: 'var(--teal-600)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '14px', fontFamily: 'var(--display)' }}>{initials}</div>
                    </div>
                    
                    <div className="gig-media-body" style={{ padding: '16px' }}>
                      <div className="gig-media-header" style={{ marginBottom: '6px' }}>
                        <div>
                          <h3 className="gig-media-title" style={{ fontSize: '16px', marginBottom: '2px' }}>{name}</h3>
                          <p className="gig-media-org" style={{ fontSize: '13px' }}>Submitted work for <strong>{s.gigs?.title}</strong></p>
                        </div>
                        <span style={{ fontSize: '12px', color: 'var(--muted)', flexShrink: 0 }}>
                          {new Date(s.submitted_at).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" })}
                        </span>
                      </div>
                    </div>
                    <div style={{ padding: '16px 20px 16px 8px', display: 'flex', gap: '8px', flexShrink: 0 }}>
                      <Link to={`/dashboard/org/gigs/${s.gig_id}/volunteers/${s.application_id}`} className="gig-action" style={{ textDecoration: 'none', padding: '8px 16px', fontSize: '13px', background: 'var(--teal-600)', color: 'white', border: 'none' }}>Review Work</Link>
                    </div>
                  </div>
                )
              })}
            </div>
        </div>}

        {/* Active Gigs Carousel */}
        <div className="gig-carousel-wrapper rise">
          <div className="gig-carousel-header">
            <h2 className="gig-carousel-title">Your Gigs</h2>
            <Link to="/dashboard/org/gigs" style={{ fontSize: '14px', color: 'var(--purple-600)', fontWeight: 600, textDecoration: 'none' }}>View all →</Link>
          </div>
          <div className="gig-carousel">
            {activeGigs.length === 0 ? (
              null
            ) : activeGigs.map((g, i) => (
              <Link key={i} to={`/dashboard/org/gigs/${g.id}`} className="gig-media-card-horizontal" style={{ textDecoration: 'none' }}>
                <div className="gig-media-cover-horizontal" style={{ backgroundImage: `url(${coverFor(g.image_url, g.id)})` }} />
                <div className="gig-media-body-horizontal">
                  <h3 className="gig-media-title" style={{ fontSize: '16px' }}>{g.title}</h3>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', flexWrap: 'wrap', gap: '8px' }}>
                    <span className="tag status" style={{ backgroundColor: g.status === 'published' ? '#C9FAE3' : '#D6E8DF', color: g.status === 'published' ? '#0B5A38' : 'var(--body)', textTransform: 'capitalize' }}>{g.status}</span>
                  </div>
                </div>
              </Link>
            ))}
            {/* New Gig CTA */}
            <Link to="/dashboard/org/gigs/new" className="gig-media-card-horizontal" style={{ border: '2px dashed #D6E8DF', backgroundColor: 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', minHeight: '200px' }}>
              <div style={{ textAlign: 'center', padding: '24px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-600)', margin: '0 auto 12px', border: '1.5px solid #D6E8DF' }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)' }}>Create a New Gig</div>
                <div style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>Get help from skilled volunteers</div>
              </div>
            </Link>
          </div>
        </div>
        <OnboardingChecklist organization={org} stats={stats} />
      </div>
    </>
  );
};

export default OrgDashboard;
