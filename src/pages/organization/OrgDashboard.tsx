import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { hasEnded } from '../../lib/publicGigs';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import OnboardingChecklist from '../../components/dashboard/OnboardingChecklist';
import { GigTile } from '../../redesign/GigTile';
import { Tick } from '../../redesign/parts';

const day = (value: string) => new Date(value).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short' });

const OrgDashboard: React.FC = () => {
  const { user } = useAuth();
  const [org, setOrg] = useState<any>(null);
  const [stats, setStats] = useState({ activeGigs: 0, pending: 0, pendingSubs: 0, volunteersEngaged: 0, certsIssued: 0 });
  const [applicants, setApplicants] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [gigs, setGigs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      if (!user) return;
      try {
        const { data: orgData } = await supabase.from('organizations').select('*').eq('user_id', user.id).single();
        if (!orgData) return;
        setOrg(orgData);

        const [posted, waiting, handedIn, accepted, certs] = await Promise.all([
          supabase.from('gigs').select('*').eq('organization_id', orgData.id).in('status', ['published', 'active']).order('created_at', { ascending: false }),
          supabase
            .from('applications')
            .select('*, volunteer_profiles(full_name), gigs!inner(title, organization_id)', { count: 'exact' })
            .eq('gigs.organization_id', orgData.id)
            .eq('status', 'pending')
            .order('applied_at', { ascending: false })
            .limit(5),
          supabase
            .from('submissions')
            .select('*, applications(volunteer_profiles(full_name)), gigs!inner(title, organization_id)', { count: 'exact' })
            .eq('gigs.organization_id', orgData.id)
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(5),
          supabase.from('applications').select('volunteer_id, gigs!inner(organization_id)').eq('gigs.organization_id', orgData.id).in('status', ['accepted', 'completed', 'certified']),
          supabase.from('certificates').select('id, gigs!inner(organization_id)', { count: 'exact', head: true }).eq('gigs.organization_id', orgData.id),
        ]);

        const open = (posted.data ?? []).filter((gig) => !hasEnded(gig));
        setGigs(open);
        setApplicants(waiting.data ?? []);
        setSubmissions(handedIn.data ?? []);
        setStats({
          activeGigs: open.length,
          pending: waiting.count ?? 0,
          pendingSubs: handedIn.count ?? 0,
          volunteersEngaged: new Set(accepted.data?.map((a) => a.volunteer_id)).size,
          certsIssued: certs.count ?? 0,
        });
      } catch (error) {
        console.error('Could not load the home screen', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboard();
  }, [user]);

  if (loading) return <LoadingScreen message="Opening your home" fullScreen />;

  const verified = org?.verification_status === 'verified';
  const todo = [
    ...applicants.map((a) => ({
      key: `a${a.id}`,
      name: a.volunteer_profiles?.full_name || 'A volunteer',
      what: `Applied for ${a.gigs?.title}`,
      when: a.applied_at,
      to: `/dashboard/org/gigs/${a.gig_id}/applicants`,
      label: 'Review',
    })),
    ...submissions.map((s) => ({
      key: `s${s.id}`,
      name: s.applications?.volunteer_profiles?.full_name || 'A volunteer',
      what: `Handed in work for ${s.gigs?.title}`,
      when: s.created_at,
      to: `/dashboard/org/gigs/${s.gig_id}/submissions`,
      label: 'Check work',
    })),
  ];
  const waiting = stats.pending + stats.pendingSubs;

  return (
    <div className="a-home">
      <div className="a-top">
        <div>
          <h1>{org?.name || 'Your organisation'}</h1>
          {org && (
            <p>
              {verified ? (
                <>
                  <Tick size={26} /> Verified by Ralvo
                </>
              ) : org.cac_number ? (
                'We’re checking your organisation. Your gigs reach the Ralvo home page once you’re verified.'
              ) : (
                'Add your CAC number to get verified.'
              )}
            </p>
          )}
        </div>
        <Link className="a-btn" to="/dashboard/org/gigs/new">
          <Plus size={20} strokeWidth={3} aria-hidden="true" />
          Post a gig
        </Link>
      </div>

      <section className="a-stats a-four" aria-label="At a glance">
        <Link className="a-stat" to="/dashboard/org/gigs">
          <b>{stats.activeGigs}</b>
          Open {stats.activeGigs === 1 ? 'gig' : 'gigs'}
        </Link>
        <div className="a-stat">
          <b>{waiting}</b>
          Waiting for you
        </div>
        <Link className="a-stat" to="/dashboard/org/impact">
          <b>{stats.volunteersEngaged}</b>
          {stats.volunteersEngaged === 1 ? 'Volunteer' : 'Volunteers'}
        </Link>
        <div className="a-stat">
          <b>{stats.certsIssued}</b>
          {stats.certsIssued === 1 ? 'Certificate given' : 'Certificates given'}
        </div>
      </section>

      <div className="a-split">
        <section className="a-card">
          <h2>{waiting ? 'Waiting for you' : 'Nothing is waiting'}</h2>
          {waiting === 0 && <p>New applicants, and work that volunteers hand in, will show up here.</p>}
          {todo.length > 0 && (
            <ul className="a-rows">
              {todo.map((item) => (
                <li key={item.key}>
                  <i aria-hidden="true">{item.name.trim().charAt(0).toUpperCase()}</i>
                  <span>
                    <b>{item.name}</b>
                    {item.what}
                    {item.when && `, ${day(item.when)}`}
                  </span>
                  <Link className="a-btn a-soft" to={item.to}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <OnboardingChecklist organization={org} stats={stats} />
      </div>

      <div className="a-head">
        <h2>Open gigs</h2>
        <Link to="/dashboard/org/gigs">See all gigs</Link>
      </div>
      {gigs.length > 0 ? (
        <div className="rv a-tiles">
          <div className="r-gg r-all">
            {gigs.slice(0, 4).map((gig) => (
              <GigTile key={gig.id} gig={gig} to={`/dashboard/org/gigs/${gig.id}`} note="Manage" />
            ))}
          </div>
        </div>
      ) : (
        <div className="a-card a-none">
          <div className="a-shut" aria-hidden="true" />
          <h2>No open gigs</h2>
          <p>Post one and volunteers can start applying.</p>
          <Link className="a-btn" to="/dashboard/org/gigs/new">
            Post a gig
          </Link>
        </div>
      )}
    </div>
  );
};

export default OrgDashboard;
