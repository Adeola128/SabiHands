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
import { Plus } from 'lucide-react';
import GigRow from '../../components/gig/GigRow';
import { Face } from '../../components/gig/parts';
import './org.css';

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
        supabase.from('gigs').select('*, applications(id, status, attendance(attended)), certificates(id)').eq('organization_id', orgData.id).order('created_at', { ascending: false }).limit(200),
        mine(supabase.from('applications').select('*, volunteer_profiles(full_name, avatar_url), gigs!inner(title, organization_id)', { count: 'exact' })).eq('status', 'pending').order('applied_at', { ascending: true }).limit(5),
        mine(supabase.from('submissions').select('*, applications(volunteer_profiles(full_name, avatar_url)), gigs!inner(title, organization_id)', { count: 'exact' })).eq('status', 'pending').order('submitted_at', { ascending: true }).limit(5),
        mine(supabase.from('applications').select('volunteer_id, gig_id, checked_in_at, volunteer_profiles(full_name), attendance (id, attended), gigs!inner(organization_id)')).eq('status', 'accepted'),
        mine(supabase.from('certificates').select('id, gigs!inner(organization_id)', { count: 'exact', head: true })),
        supabase.from('organization_members').select('*', { count: 'exact', head: true }).eq('organization_id', orgData.id),
      ]);
      const gigs = (gigsRes.data ?? []) as any[];
      const open = gigs.filter((gig) => ['published', 'active'].includes(gig.status) && !isOver(gig));
      setActiveGigs([...open].sort((a, b) => (a.date_start ? Date.parse(a.date_start) : Infinity) - (b.date_start ? Date.parse(b.date_start) : Infinity)).slice(0, 4));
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

  if (loading) return <LoadingScreen message="Loading" fullScreen={false} />;

  const waiting = [
    ...pendingSubmissions.map((one) => ({ key: one.id, person: one.applications?.volunteer_profiles, line: 'sent work for', gig: one.gigs?.title, to: `/dashboard/org/gigs/${one.gig_id}/volunteers/${one.application_id}`, label: 'Check it' })),
    ...pendingApplicants.map((one) => ({ key: one.id, person: one.volunteer_profiles, line: 'applied for', gig: one.gigs?.title, to: `/dashboard/org/gigs/${one.gig_id}/applicants`, label: 'Answer' })),
  ];
  const total = stats.pending + stats.pendingSubs;

  return (
    <div className="gp og">
      <header className="og-top"><h1>{org?.name || 'Your organisation'}</h1>{step?.to !== '/dashboard/org/gigs/new' && step?.also?.to !== '/dashboard/org/gigs/new' && <Link to="/dashboard/org/gigs/new" className="gp-btn mint"><Plus size={20} strokeWidth={2.8} aria-hidden="true" />Post a gig</Link>}</header>
      <div className="og-home">
        <div>
          {step && <NextStep step={step} />}
          {waiting.length > 0 && (
            <section className="og-sec" aria-label="Waiting for you">
              <header><h2>Waiting for you</h2><span className="gp-chip new">{total}</span></header>
              {waiting.slice(0, 3).map((one) => (
                <article className="og-wait" key={one.key}>
                  <Face name={one.person?.full_name ?? 'Volunteer'} picture={one.person?.avatar_url} />
                  <div><h3>{one.person?.full_name ?? 'Volunteer'}</h3><p>{one.line} {one.gig}</p></div>
                  <Link className="gp-btn small light" to={one.to} aria-label={`${one.label}: ${one.person?.full_name ?? 'Volunteer'}`}>{one.label}</Link>
                </article>
              ))}
              {total > 3 && <p className="gp-soft">And {total - 3} more. Open a gig to see everyone.</p>}
            </section>
          )}
          {activeGigs.length > 0 && (
            <section className="og-sec" aria-label="Coming up">
              <header><h2>Coming up</h2><Link to="/dashboard/org/gigs">All your gigs</Link></header>
              {activeGigs.map((gig) => <GigRow key={gig.id} gig={gig} />)}
            </section>
          )}
        </div>
        <aside>
          <div className="og-nums">
            <Link to="/dashboard/org/gigs"><b>{stats.activeGigs}</b>{stats.activeGigs === 1 ? 'gig open' : 'gigs open'}</Link>
            <div className={total ? 'now' : ''}><b>{total}</b>waiting for you</div>
            <div><b>{stats.volunteersEngaged}</b>{stats.volunteersEngaged === 1 ? 'volunteer' : 'volunteers'} so far</div>
            <Link to="/dashboard/org/impact"><b>{stats.certsIssued}</b>{stats.certsIssued === 1 ? 'certificate' : 'certificates'} given</Link>
          </div>
          <OnboardingChecklist organization={org} stats={stats} />
        </aside>
      </div>
    </div>
  );
};

export default OrgDashboard;
